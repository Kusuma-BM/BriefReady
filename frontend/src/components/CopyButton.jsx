import { useEffect, useState } from 'react'
import { copyTextToClipboard } from '../utils/clipboard'
import { CheckIcon, CopyIcon } from './Icons'

export function CopyButton({ getText, label = 'Copy', copiedLabel = 'Copied', className = 'btn btn-secondary btn-sm' }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return undefined
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])

  async function handleCopy() {
    const ok = await copyTextToClipboard(getText())
    if (ok) {
      setCopied(true)
    }
  }

  return (
    <button
      type="button"
      className={`${className} ${copied ? 'btn-copy-done' : ''}`}
      onClick={handleCopy}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
      {copied ? copiedLabel : label}
    </button>
  )
}
