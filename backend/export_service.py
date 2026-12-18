from functools import lru_cache
from io import BytesIO
from pathlib import Path
import re
from xml.sax.saxutils import escape

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Pt, RGBColor
from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from schemas import ExportBriefRequest

INK_HEX = "#0F172A"
SLATE_HEX = "#475569"
MUTED_HEX = "#64748B"
ACCENT_HEX = "#3B5BDB"
BORDER_HEX = "#CBD5E1"
BG_SUBTLE_HEX = "#F1F5F9"


def build_export_filename(project_title: str, extension: str) -> str:
    """Create a safe lowercase download filename derived from the project title."""
    slug = re.sub(r"[^a-z0-9]+", "-", (project_title or "").lower()).strip("-")
    base = slug[:60].strip("-") if slug else "project-brief"
    if not base.endswith("brief"):
        base = f"{base}-brief"
    return f"{base}.{extension}"


# ---------------------------------------------------------------------------
# DOCX Generation (python-docx)
# ---------------------------------------------------------------------------

def _add_xml_field(run, field_name: str) -> None:
    fld_char_begin = parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="begin"/>')
    instr_text = parse_xml(f'<w:instrText {nsdecls("w")} xml:space="preserve"> {field_name} </w:instrText>')
    fld_char_separate = parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="separate"/>')
    fld_char_end = parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>')
    run._r.append(fld_char_begin)
    run._r.append(instr_text)
    run._r.append(fld_char_separate)
    run._r.append(fld_char_end)


def _add_bottom_border(paragraph, color_hex: str = "CBD5E1") -> None:
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "6")
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), color_hex)
    p_bdr.append(bottom)
    p_pr.append(p_bdr)


def _add_docx_section_heading(doc: Document, title: str) -> None:
    heading = doc.add_paragraph()
    heading.paragraph_format.space_before = Pt(14)
    heading.paragraph_format.space_after = Pt(6)
    heading.paragraph_format.keep_with_next = True
    run = heading.add_run(title)
    run.bold = True
    run.font.size = Pt(13)
    run.font.color.rgb = RGBColor(0x3B, 0x5B, 0xDB)
    _add_bottom_border(heading, "C7D2FE")


def _add_docx_empty_note(doc: Document, text: str) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(6)
    run = p.add_run(text)
    run.italic = True
    run.font.size = Pt(10)
    run.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)


def _add_docx_requirement_list(doc: Document, items: list, *, is_missing: bool = False) -> None:
    if not items:
        _add_docx_empty_note(doc, "No items listed in this section.")
        return

    for idx, item in enumerate(items, start=1):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.keep_with_next = True
        title_run = p.add_run(f"{idx}. {item.title}")
        title_run.bold = True
        title_run.font.size = Pt(10.5)
        title_run.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)

        if is_missing:
            status_run = p.add_run("  [Not specified]")
            status_run.font.size = Pt(9.5)
            status_run.font.color.rgb = RGBColor(0xBE, 0x12, 0x3C)

        if item.description:
            desc_p = doc.add_paragraph()
            desc_p.paragraph_format.left_indent = Inches(0.2)
            desc_p.paragraph_format.space_before = Pt(0)
            desc_p.paragraph_format.space_after = Pt(2)
            desc_run = desc_p.add_run(item.description)
            desc_run.font.size = Pt(10)
            desc_run.font.color.rgb = RGBColor(0x33, 0x41, 0x55)

        impact = getattr(item, "impact", "")
        if impact:
            imp_p = doc.add_paragraph()
            imp_p.paragraph_format.left_indent = Inches(0.2)
            imp_p.paragraph_format.space_before = Pt(0)
            imp_p.paragraph_format.space_after = Pt(2)
            lbl = imp_p.add_run("Impact: ")
            lbl.bold = True
            lbl.font.size = Pt(9.5)
            lbl.font.color.rgb = RGBColor(0x47, 0x55, 0x69)
            val = imp_p.add_run(impact)
            val.font.size = Pt(9.5)
            val.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

        evidence = getattr(item, "evidence", None)
        if evidence and not is_missing:
            ev_p = doc.add_paragraph()
            ev_p.paragraph_format.left_indent = Inches(0.2)
            ev_p.paragraph_format.space_before = Pt(0)
            ev_p.paragraph_format.space_after = Pt(2)
            lbl = ev_p.add_run("Evidence: ")
            lbl.bold = True
            lbl.font.size = Pt(9.5)
            lbl.font.color.rgb = RGBColor(0x3B, 0x5B, 0xDB)
            val = ev_p.add_run(f'"{evidence}"')
            val.italic = True
            val.font.size = Pt(9.5)
            val.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

            ev_trans = getattr(item, "evidence_translation", "")
            if ev_trans:
                tr_p = doc.add_paragraph()
                tr_p.paragraph_format.left_indent = Inches(0.2)
                tr_p.paragraph_format.space_before = Pt(0)
                tr_p.paragraph_format.space_after = Pt(5)
                tr_lbl = tr_p.add_run("Translation: ")
                tr_lbl.bold = True
                tr_lbl.font.size = Pt(9.5)
                tr_lbl.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)
                tr_val = tr_p.add_run(ev_trans)
                tr_val.font.size = Pt(9.5)
                tr_val.font.color.rgb = RGBColor(0x47, 0x55, 0x69)


def generate_docx_bytes(brief: ExportBriefRequest) -> bytes:
    """Render the current brief data as a formatted Word (.docx) document."""
    doc = Document()

    normal_style = doc.styles["Normal"]
    normal_style.font.name = "Nirmala UI"
    normal_style.font.size = Pt(10.5)
    normal_style.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)
    r_pr = normal_style.element.get_or_add_rPr()
    r_fonts = r_pr.find(qn("w:rFonts"))
    if r_fonts is None:
        r_fonts = OxmlElement("w:rFonts")
        r_pr.insert(0, r_fonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        r_fonts.set(qn(attr), "Nirmala UI")

    section = doc.sections[0]
    section.top_margin = Inches(0.75)
    section.bottom_margin = Inches(0.75)
    section.left_margin = Inches(0.8)
    section.right_margin = Inches(0.8)

    # Header & footer with dynamic Word page numbering
    header_p = section.header.paragraphs[0]
    header_p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    h_run = header_p.add_run("BriefReady — Project Brief")
    h_run.font.size = Pt(8.5)
    h_run.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)

    footer_p = section.footer.paragraphs[0]
    footer_p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    f_left = footer_p.add_run("Page ")
    f_left.font.size = Pt(8.5)
    f_left.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)
    page_run = footer_p.add_run()
    page_run.font.size = Pt(8.5)
    page_run.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)
    _add_xml_field(page_run, "PAGE")
    f_mid = footer_p.add_run(" of ")
    f_mid.font.size = Pt(8.5)
    f_mid.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)
    numpages_run = footer_p.add_run()
    numpages_run.font.size = Pt(8.5)
    numpages_run.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)
    _add_xml_field(numpages_run, "NUMPAGES")

    # Document Title
    title_p = doc.add_paragraph()
    title_p.paragraph_format.space_before = Pt(0)
    title_p.paragraph_format.space_after = Pt(4)
    title_run = title_p.add_run(brief.project_overview.project_title or "Project Brief")
    title_run.bold = True
    title_run.font.size = Pt(20)
    title_run.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)

    sub_p = doc.add_paragraph()
    sub_p.paragraph_format.space_after = Pt(10)
    lang_suffix = ""
    if brief.language_info:
        lang_suffix = (
            f"   |   Input: {brief.language_info.detected_language}"
            f"{' (Mixed)' if brief.language_info.is_mixed else ''}"
            f"   |   Output: {brief.language_info.output_language}"
        )
    sub_run = sub_p.add_run(
        f"Clarity Score: {brief.clarity_score.score}/100 ({brief.clarity_score.label}){lang_suffix}"
    )
    sub_run.bold = True
    sub_run.font.size = Pt(10.5)
    sub_run.font.color.rgb = RGBColor(0x3B, 0x5B, 0xDB)

    # 1. Project Overview & Clarity Score
    _add_docx_section_heading(doc, "1. Project Overview & Clarity Score")
    overview_table = doc.add_table(rows=3, cols=2)
    overview_table.style = "Table Grid"
    meta_rows = [
        ("Client / Context", brief.project_overview.client_context or "Not specified"),
        ("Target Timeline", brief.project_overview.target_timeline or "Not specified"),
        (
            "Clarity Score",
            f"{brief.clarity_score.score}/100 — {brief.clarity_score.label}"
            + (f" ({brief.clarity_score.note})" if brief.clarity_score.note else ""),
        ),
    ]
    for row_idx, (label, val) in enumerate(meta_rows):
        row = overview_table.rows[row_idx]
        c0, c1 = row.cells[0], row.cells[1]
        c0.width = Inches(1.7)
        c1.width = Inches(5.2)
        p0 = c0.paragraphs[0]
        p0.paragraph_format.space_before = Pt(3)
        p0.paragraph_format.space_after = Pt(3)
        r0 = p0.add_run(label)
        r0.bold = True
        r0.font.size = Pt(9.5)
        r0.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

        p1 = c1.paragraphs[0]
        p1.paragraph_format.space_before = Pt(3)
        p1.paragraph_format.space_after = Pt(3)
        r1 = p1.add_run(val)
        r1.font.size = Pt(9.5)

    sum_p = doc.add_paragraph()
    sum_p.paragraph_format.space_before = Pt(8)
    sum_p.paragraph_format.space_after = Pt(4)
    sum_lbl = sum_p.add_run("Summary: ")
    sum_lbl.bold = True
    sum_lbl.font.size = Pt(10)
    sum_val = sum_p.add_run(brief.project_overview.summary or "No summary provided.")
    sum_val.font.size = Pt(10)

    # 2. Confirmed Requirements
    _add_docx_section_heading(doc, f"2. Confirmed Requirements ({len(brief.confirmed_requirements)})")
    _add_docx_requirement_list(doc, brief.confirmed_requirements)

    # 3. Unclear Requirements
    _add_docx_section_heading(doc, f"3. Unclear Requirements ({len(brief.unclear_requirements)})")
    _add_docx_requirement_list(doc, brief.unclear_requirements)

    # 4. Missing Requirements
    _add_docx_section_heading(doc, f"4. Missing Requirements ({len(brief.missing_requirements)})")
    _add_docx_requirement_list(doc, brief.missing_requirements, is_missing=True)

    # 5. Deliverables Checklist
    done_count = sum(1 for d in brief.deliverables_checklist if d.completed)
    total_del = len(brief.deliverables_checklist)
    _add_docx_section_heading(
        doc, f"5. Deliverables Checklist ({done_count}/{total_del} completed)"
    )
    if not brief.deliverables_checklist:
        _add_docx_empty_note(doc, "No deliverables listed in this section.")
    else:
        for item in brief.deliverables_checklist:
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(3)
            p.paragraph_format.space_after = Pt(3)
            status_box = "[x]" if item.completed else "[ ]"
            box_run = p.add_run(f"{status_box} ")
            box_run.bold = True
            box_run.font.name = "Consolas"
            box_run.font.size = Pt(10)
            box_run.font.color.rgb = (
                RGBColor(0x05, 0x96, 0x69) if item.completed else RGBColor(0x47, 0x55, 0x69)
            )
            title_run = p.add_run(item.title)
            title_run.font.size = Pt(10.5)
            if item.owner:
                owner_run = p.add_run(f"  —  {item.owner}")
                owner_run.font.size = Pt(9.5)
                owner_run.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)
            state_run = p.add_run("  (Completed)" if item.completed else "  (Pending)")
            state_run.font.size = Pt(9)
            state_run.font.color.rgb = (
                RGBColor(0x05, 0x96, 0x69) if item.completed else RGBColor(0x64, 0x74, 0x8B)
            )

    # 6. Client Questions
    _add_docx_section_heading(doc, f"6. Questions for the Client ({len(brief.client_questions)})")
    if not brief.client_questions:
        _add_docx_empty_note(doc, "No client questions listed in this section.")
    else:
        for idx, q in enumerate(brief.client_questions, start=1):
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(4)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.keep_with_next = True
            num_run = p.add_run(f"{idx}. [{q.priority.upper()}] ")
            num_run.bold = True
            num_run.font.size = Pt(10)
            num_run.font.color.rgb = RGBColor(0x3B, 0x5B, 0xDB)
            q_run = p.add_run(q.question)
            q_run.bold = True
            q_run.font.size = Pt(10.5)
            if q.reason:
                r_p = doc.add_paragraph()
                r_p.paragraph_format.left_indent = Inches(0.2)
                r_p.paragraph_format.space_before = Pt(0)
                r_p.paragraph_format.space_after = Pt(4)
                r_run = r_p.add_run(f"Why it matters: {q.reason}")
                r_run.font.size = Pt(9.5)
                r_run.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

    # 7. Contradictions & Conflicting Requirements
    _add_docx_section_heading(doc, f"7. Conflicting Requirements ({len(brief.contradictions)})")
    if not brief.contradictions:
        _add_docx_empty_note(doc, "No conflicting requirements detected in this request.")
    else:
        for idx, con in enumerate(brief.contradictions, start=1):
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(4)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.keep_with_next = True
            t_run = p.add_run(f"{idx}. {con.summary}")
            t_run.bold = True
            t_run.font.size = Pt(10.5)
            t_run.font.color.rgb = RGBColor(0xBE, 0x12, 0x3C)

            d_p = doc.add_paragraph()
            d_p.paragraph_format.left_indent = Inches(0.2)
            d_p.paragraph_format.space_before = Pt(0)
            d_p.paragraph_format.space_after = Pt(2)
            d_run = d_p.add_run(con.details)
            d_run.font.size = Pt(10)

            for p_idx, phrase in enumerate(con.source_phrases, start=1):
                sp_p = doc.add_paragraph()
                sp_p.paragraph_format.left_indent = Inches(0.2)
                sp_p.paragraph_format.space_before = Pt(0)
                sp_p.paragraph_format.space_after = Pt(1)
                lbl = sp_p.add_run(f"Statement {p_idx}: ")
                lbl.bold = True
                lbl.font.size = Pt(9.5)
                lbl.font.color.rgb = RGBColor(0x47, 0x55, 0x69)
                val = sp_p.add_run(f'"{phrase}"')
                val.italic = True
                val.font.size = Pt(9.5)
                val.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

            if con.clarification_question:
                cq_p = doc.add_paragraph()
                cq_p.paragraph_format.left_indent = Inches(0.2)
                cq_p.paragraph_format.space_before = Pt(1)
                cq_p.paragraph_format.space_after = Pt(4)
                cq_lbl = cq_p.add_run("Ask client: ")
                cq_lbl.bold = True
                cq_lbl.font.size = Pt(9.5)
                cq_lbl.font.color.rgb = RGBColor(0x3B, 0x5B, 0xDB)
                cq_val = cq_p.add_run(con.clarification_question)
                cq_val.font.size = Pt(9.5)

    # 8. Vague Terms & Scope Risks
    _add_docx_section_heading(doc, f"8. Vague Terms & Scope Risks ({len(brief.vague_terms)})")
    if not brief.vague_terms:
        _add_docx_empty_note(doc, "No risky vague expressions flagged in this request.")
    else:
        for idx, vt in enumerate(brief.vague_terms, start=1):
            cat_label = vt.category.replace("_", " ").title()
            risk_label = f"{vt.risk_level.upper()} RISK"
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(4)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.keep_with_next = True
            t_run = p.add_run(f'{idx}. "{vt.term}"  [{risk_label} | {cat_label}]')
            t_run.bold = True
            t_run.font.size = Pt(10.5)
            t_run.font.color.rgb = RGBColor(0xB4, 0x53, 0x09)

            sp_p = doc.add_paragraph()
            sp_p.paragraph_format.left_indent = Inches(0.2)
            sp_p.paragraph_format.space_before = Pt(0)
            sp_p.paragraph_format.space_after = Pt(2)
            sp_lbl = sp_p.add_run("Source phrase: ")
            sp_lbl.bold = True
            sp_lbl.font.size = Pt(9.5)
            sp_val = sp_p.add_run(f'"{vt.source_phrase}"')
            sp_val.italic = True
            sp_val.font.size = Pt(9.5)

            r_p = doc.add_paragraph()
            r_p.paragraph_format.left_indent = Inches(0.2)
            r_p.paragraph_format.space_before = Pt(0)
            r_p.paragraph_format.space_after = Pt(2)
            r_run = r_p.add_run(f"Why risky: {vt.reason}")
            r_run.font.size = Pt(9.5)

            if vt.impact:
                i_p = doc.add_paragraph()
                i_p.paragraph_format.left_indent = Inches(0.2)
                i_p.paragraph_format.space_before = Pt(0)
                i_p.paragraph_format.space_after = Pt(2)
                i_run = i_p.add_run(f"Possible impact: {vt.impact}")
                i_run.font.size = Pt(9.5)
                i_run.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

            if vt.clarification_question:
                q_p = doc.add_paragraph()
                q_p.paragraph_format.left_indent = Inches(0.2)
                q_p.paragraph_format.space_before = Pt(0)
                q_p.paragraph_format.space_after = Pt(4)
                q_lbl = q_p.add_run("Ask client: ")
                q_lbl.bold = True
                q_lbl.font.size = Pt(9.5)
                q_lbl.font.color.rgb = RGBColor(0x3B, 0x5B, 0xDB)
                q_val = q_p.add_run(vt.clarification_question)
                q_val.font.size = Pt(9.5)

    buffer = BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


# ---------------------------------------------------------------------------
# PDF Generation (reportlab)
# ---------------------------------------------------------------------------

@lru_cache(maxsize=1)
def _ensure_unicode_pdf_fonts() -> tuple[str, str]:
    """Register Unicode fonts covering English, Kannada, Hindi, Telugu, and Tamil."""
    nirmala_ttc = Path(r"C:\Windows\Fonts\Nirmala.ttc")
    if nirmala_ttc.exists():
        try:
            pdfmetrics.registerFont(TTFont("BriefUnicode", str(nirmala_ttc), subfontIndex=0))
            pdfmetrics.registerFont(TTFont("BriefUnicode-Bold", str(nirmala_ttc), subfontIndex=1))
            pdfmetrics.registerFontFamily(
                "BriefUnicode",
                normal="BriefUnicode",
                bold="BriefUnicode-Bold",
                italic="BriefUnicode",
                boldItalic="BriefUnicode-Bold",
            )
            return ("BriefUnicode", "BriefUnicode-Bold")
        except Exception:
            pass

    fallback_ttfs = [
        Path("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
    ]
    for path in fallback_ttfs:
        if path.exists():
            try:
                pdfmetrics.registerFont(TTFont("BriefUnicode", str(path)))
                pdfmetrics.registerFontFamily(
                    "BriefUnicode",
                    normal="BriefUnicode",
                    bold="BriefUnicode",
                    italic="BriefUnicode",
                    boldItalic="BriefUnicode",
                )
                return ("BriefUnicode", "BriefUnicode")
            except Exception:
                pass

    return ("Helvetica", "Helvetica-Bold")


class _NumberedCanvas(canvas.Canvas):
    """Two-pass ReportLab canvas that draws 'Page X of Y' footers on every page."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_page_chrome(num_pages)
            super().showPage()
        super().save()

    def _draw_page_chrome(self, page_count: int) -> None:
        font_regular, _ = _ensure_unicode_pdf_fonts()
        self.saveState()
        self.setFont(font_regular, 8.5)
        self.setFillColor(colors.HexColor(MUTED_HEX))
        self.drawString(0.75 * inch, 0.48 * inch, "BriefReady Project Brief")
        self.drawRightString(
            LETTER[0] - 0.75 * inch,
            0.48 * inch,
            f"Page {self._pageNumber} of {page_count}",
        )
        self.restoreState()


def _safe(text: str | None) -> str:
    return escape(text or "")


def _build_pdf_styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    font_regular, font_bold = _ensure_unicode_pdf_fonts()
    return {
        "title": ParagraphStyle(
            "BriefTitle",
            parent=base["Title"],
            fontName=font_bold,
            fontSize=20,
            leading=25,
            textColor=colors.HexColor(INK_HEX),
            spaceAfter=4,
            alignment=0,
        ),
        "subtitle": ParagraphStyle(
            "BriefSubtitle",
            parent=base["Normal"],
            fontName=font_bold,
            fontSize=10.5,
            leading=14,
            textColor=colors.HexColor(ACCENT_HEX),
            spaceAfter=10,
        ),
        "section": ParagraphStyle(
            "BriefSection",
            parent=base["Heading2"],
            fontName=font_bold,
            fontSize=12.5,
            leading=17,
            textColor=colors.HexColor(ACCENT_HEX),
            spaceBefore=12,
            spaceAfter=4,
            keepWithNext=True,
        ),
        "item_title": ParagraphStyle(
            "BriefItemTitle",
            parent=base["Normal"],
            fontName=font_bold,
            fontSize=10.5,
            leading=14.5,
            textColor=colors.HexColor(INK_HEX),
            spaceBefore=4,
            spaceAfter=2,
            keepWithNext=True,
        ),
        "body": ParagraphStyle(
            "BriefBody",
            parent=base["Normal"],
            fontName=font_regular,
            fontSize=10,
            leading=14.5,
            textColor=colors.HexColor("#334155"),
            leftIndent=12,
            spaceAfter=2,
        ),
        "meta": ParagraphStyle(
            "BriefMeta",
            parent=base["Normal"],
            fontName=font_regular,
            fontSize=9.5,
            leading=13.5,
            textColor=colors.HexColor(SLATE_HEX),
            leftIndent=12,
            spaceAfter=2,
        ),
        "evidence": ParagraphStyle(
            "BriefEvidence",
            parent=base["Normal"],
            fontName=font_regular,
            fontSize=9.5,
            leading=13.5,
            textColor=colors.HexColor(SLATE_HEX),
            leftIndent=12,
            spaceAfter=4,
        ),
        "empty": ParagraphStyle(
            "BriefEmpty",
            parent=base["Normal"],
            fontName=font_regular,
            fontSize=9.5,
            leading=13.5,
            textColor=colors.HexColor(MUTED_HEX),
            spaceAfter=6,
        ),
        "table_label": ParagraphStyle(
            "BriefTableLabel",
            parent=base["Normal"],
            fontName=font_bold,
            fontSize=9.5,
            leading=13.5,
            textColor=colors.HexColor(SLATE_HEX),
        ),
        "table_val": ParagraphStyle(
            "BriefTableVal",
            parent=base["Normal"],
            fontName=font_regular,
            fontSize=9.5,
            leading=13.5,
            textColor=colors.HexColor(INK_HEX),
        ),
    }


def _append_pdf_section(story: list, styles: dict[str, ParagraphStyle], heading: str) -> None:
    story.append(Paragraph(_safe(heading), styles["section"]))
    story.append(
        HRFlowable(
            width="100%",
            thickness=0.8,
            color=colors.HexColor("#C7D2FE"),
            spaceBefore=0,
            spaceAfter=6,
        )
    )


def _append_pdf_requirements(
    story: list,
    styles: dict[str, ParagraphStyle],
    items: list,
    *,
    is_missing: bool = False,
) -> None:
    if not items:
        story.append(Paragraph("No items listed in this section.", styles["empty"]))
        return

    for idx, item in enumerate(items, start=1):
        suffix = ' <font color="#BE123C">[Not specified]</font>' if is_missing else ""
        story.append(Paragraph(f"{idx}. {_safe(item.title)}{suffix}", styles["item_title"]))
        if item.description:
            story.append(Paragraph(_safe(item.description), styles["body"]))
        impact = getattr(item, "impact", "")
        if impact:
            story.append(Paragraph(f"<b>Impact:</b> {_safe(impact)}", styles["meta"]))
        evidence = getattr(item, "evidence", None)
        if evidence and not is_missing:
            story.append(
                Paragraph(
                    f'<font color="{ACCENT_HEX}"><b>Evidence:</b></font> "{_safe(evidence)}"',
                    styles["evidence"],
                )
            )
            ev_trans = getattr(item, "evidence_translation", "")
            if ev_trans:
                story.append(
                    Paragraph(
                        f"<b>Translation:</b> {_safe(ev_trans)}",
                        styles["meta"],
                    )
                )


def generate_pdf_bytes(brief: ExportBriefRequest) -> bytes:
    """Render the current brief data as a formatted PDF document."""
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=LETTER,
        leftMargin=0.75 * inch,
        rightMargin=0.75 * inch,
        topMargin=0.7 * inch,
        bottomMargin=0.75 * inch,
        title=brief.project_overview.project_title or "BriefReady Project Brief",
    )
    styles = _build_pdf_styles()
    story: list = []

    story.append(Paragraph(_safe(brief.project_overview.project_title or "Project Brief"), styles["title"]))
    lang_suffix = ""
    if brief.language_info:
        lang_suffix = (
            f"  |  Input: {_safe(brief.language_info.detected_language)}"
            f"{' (Mixed)' if brief.language_info.is_mixed else ''}"
            f"  |  Output: {_safe(brief.language_info.output_language)}"
        )
    story.append(
        Paragraph(
            f"Clarity Score: {brief.clarity_score.score}/100 ({_safe(brief.clarity_score.label)}){lang_suffix}",
            styles["subtitle"],
        )
    )

    # 1. Project Overview & Clarity Score
    _append_pdf_section(story, styles, "1. Project Overview & Clarity Score")
    score_text = f"{brief.clarity_score.score}/100 — {brief.clarity_score.label}"
    if brief.clarity_score.note:
        score_text += f" ({brief.clarity_score.note})"

    overview_rows = [
        [
            Paragraph("Client / Context", styles["table_label"]),
            Paragraph(_safe(brief.project_overview.client_context or "Not specified"), styles["table_val"]),
        ],
        [
            Paragraph("Target Timeline", styles["table_label"]),
            Paragraph(_safe(brief.project_overview.target_timeline or "Not specified"), styles["table_val"]),
        ],
        [
            Paragraph("Clarity Score", styles["table_label"]),
            Paragraph(_safe(score_text), styles["table_val"]),
        ],
        [
            Paragraph("Summary", styles["table_label"]),
            Paragraph(_safe(brief.project_overview.summary or "No summary provided."), styles["table_val"]),
        ],
    ]
    overview_table = Table(overview_rows, colWidths=[1.55 * inch, 5.45 * inch])
    overview_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor(BG_SUBTLE_HEX)),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor(BORDER_HEX)),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story.append(overview_table)
    story.append(Spacer(1, 4))

    # 2-4. Requirement Sections
    _append_pdf_section(story, styles, f"2. Confirmed Requirements ({len(brief.confirmed_requirements)})")
    _append_pdf_requirements(story, styles, brief.confirmed_requirements)

    _append_pdf_section(story, styles, f"3. Unclear Requirements ({len(brief.unclear_requirements)})")
    _append_pdf_requirements(story, styles, brief.unclear_requirements)

    _append_pdf_section(story, styles, f"4. Missing Requirements ({len(brief.missing_requirements)})")
    _append_pdf_requirements(story, styles, brief.missing_requirements, is_missing=True)

    # 5. Deliverables Checklist
    done_count = sum(1 for d in brief.deliverables_checklist if d.completed)
    total_del = len(brief.deliverables_checklist)
    _append_pdf_section(story, styles, f"5. Deliverables Checklist ({done_count}/{total_del} completed)")
    if not brief.deliverables_checklist:
        story.append(Paragraph("No deliverables listed in this section.", styles["empty"]))
    else:
        for item in brief.deliverables_checklist:
            box = "[x]" if item.completed else "[ ]"
            status_word = "Completed" if item.completed else "Pending"
            color = "#059669" if item.completed else SLATE_HEX
            owner_part = f" — {_safe(item.owner)}" if item.owner else ""
            line = (
                f'<font name="Courier" color="{color}"><b>{box}</b></font> '
                f'{_safe(item.title)}{owner_part} '
                f'<font color="{color}">({status_word})</font>'
            )
            story.append(Paragraph(line, styles["body"]))

    # 6. Client Questions
    _append_pdf_section(story, styles, f"6. Questions for the Client ({len(brief.client_questions)})")
    if not brief.client_questions:
        story.append(Paragraph("No client questions listed in this section.", styles["empty"]))
    else:
        for idx, q in enumerate(brief.client_questions, start=1):
            story.append(
                Paragraph(
                    f'{idx}. <font color="{ACCENT_HEX}">[{_safe(q.priority.upper())}]</font> {_safe(q.question)}',
                    styles["item_title"],
                )
            )
            if q.reason:
                story.append(Paragraph(f"<b>Why it matters:</b> {_safe(q.reason)}", styles["meta"]))

    # 7. Contradictions & Conflicting Requirements
    _append_pdf_section(story, styles, f"7. Conflicting Requirements ({len(brief.contradictions)})")
    if not brief.contradictions:
        story.append(Paragraph("No conflicting requirements detected in this request.", styles["empty"]))
    else:
        for idx, con in enumerate(brief.contradictions, start=1):
            story.append(
                Paragraph(
                    f'{idx}. <font color="#BE123C">{_safe(con.summary)}</font>',
                    styles["item_title"],
                )
            )
            story.append(Paragraph(_safe(con.details), styles["body"]))
            for p_idx, phrase in enumerate(con.source_phrases, start=1):
                story.append(
                    Paragraph(
                        f'<b>Statement {p_idx}:</b> "{_safe(phrase)}"',
                        styles["evidence"],
                    )
                )
            if con.clarification_question:
                story.append(
                    Paragraph(
                        f'<font color="{ACCENT_HEX}"><b>Ask client:</b></font> {_safe(con.clarification_question)}',
                        styles["meta"],
                    )
                )

    # 8. Vague Terms & Scope Risks
    _append_pdf_section(story, styles, f"8. Vague Terms & Scope Risks ({len(brief.vague_terms)})")
    if not brief.vague_terms:
        story.append(Paragraph("No risky vague expressions flagged in this request.", styles["empty"]))
    else:
        for idx, vt in enumerate(brief.vague_terms, start=1):
            cat_label = vt.category.replace("_", " ").title()
            risk_label = f"{vt.risk_level.upper()} RISK"
            story.append(
                Paragraph(
                    f'{idx}. <font color="#B45309">"{_safe(vt.term)}"</font> [{_safe(risk_label)} | {_safe(cat_label)}]',
                    styles["item_title"],
                )
            )
            story.append(
                Paragraph(f'<b>Source phrase:</b> "{_safe(vt.source_phrase)}"', styles["evidence"])
            )
            story.append(Paragraph(f"<b>Why risky:</b> {_safe(vt.reason)}", styles["body"]))
            if vt.impact:
                story.append(Paragraph(f"<b>Possible impact:</b> {_safe(vt.impact)}", styles["meta"]))
            if vt.clarification_question:
                story.append(
                    Paragraph(
                        f'<font color="{ACCENT_HEX}"><b>Ask client:</b></font> {_safe(vt.clarification_question)}',
                        styles["meta"],
                    )
                )

    doc.build(story, canvasmaker=_NumberedCanvas)
    return buffer.getvalue()
