import { getStatusBadgeClass, PROJECT_STATUS_STEPS } from '../utils/briefHelpers'

export function ProjectStatusBadge({ status }) {
  return <span className={getStatusBadgeClass(status)}>{status}</span>
}

export function ProjectStatusStepper({ status }) {
  const activeIndex = PROJECT_STATUS_STEPS.indexOf(status)

  return (
    <div className="status-stepper" aria-label="Project workflow progress">
      {PROJECT_STATUS_STEPS.map((step, index) => {
        const isDone = activeIndex > index
        const isCurrent = activeIndex === index
        return (
          <div
            key={step}
            className={`stepper-item ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
          >
            <span className="stepper-dot">{isDone ? '✓' : index + 1}</span>
            <span className="stepper-label">{step}</span>
          </div>
        )
      })}
    </div>
  )
}
