import { useState } from 'react'
import { analyzeRequestWithApi } from './api/briefApi'
import { Header } from './components/Header'
import { InputView } from './components/InputView'
import { ResultsDashboard } from './components/ResultsDashboard'
import { validateClientInput } from './utils/briefHelpers'
import './App.css'

function App() {
  const [rawInput, setRawInput] = useState('')
  const [validationError, setValidationError] = useState('')
  const [analysisError, setAnalysisError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [brief, setBrief] = useState(null)

  function handleInputChange(nextValue) {
    setRawInput(nextValue)
    if (validationError) {
      setValidationError(validateClientInput(nextValue))
    }
    if (analysisError) {
      setAnalysisError('')
    }
  }

  function handleSelectExample(exampleText) {
    setRawInput(exampleText)
    setValidationError('')
    setAnalysisError('')
  }

  function handleClear() {
    setRawInput('')
    setValidationError('')
    setAnalysisError('')
  }

  async function handleAnalyze() {
    const errorMessage = validateClientInput(rawInput)
    if (errorMessage) {
      setValidationError(errorMessage)
      return
    }

    setValidationError('')
    setAnalysisError('')
    setIsLoading(true)

    try {
      const result = await analyzeRequestWithApi(rawInput.trim())
      setBrief(result)
    } catch (error) {
      setAnalysisError(error.message || 'Unexpected error while analyzing client request.')
    } finally {
      setIsLoading(false)
    }
  }

  function handleBackToInput() {
    setBrief(null)
  }

  return (
    <div className="app-shell">
      <Header hasResult={Boolean(brief)} onResetToInput={handleBackToInput} />

      <main className="main-content">
        {brief ? (
          <ResultsDashboard
            brief={brief}
            onUpdateBrief={setBrief}
            onBackToInput={handleBackToInput}
          />
        ) : (
          <InputView
            rawInput={rawInput}
            onInputChange={handleInputChange}
            validationError={validationError}
            analysisError={analysisError}
            isLoading={isLoading}
            onAnalyze={handleAnalyze}
            onSelectExample={handleSelectExample}
            onClear={handleClear}
            onDismissError={() => setAnalysisError('')}
          />
        )}
      </main>
    </div>
  )
}

export default App
