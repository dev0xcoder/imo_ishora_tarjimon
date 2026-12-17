import { Moon, Sun } from 'lucide-react'

/**
 * Suyuq shisha (Liquid Glass) optik almashtirgich tugmasi.
 * Mat botiq shisha yo‘lakcha va yaltiroq ko‘tarilgan optik shisha halqa bilan ishlangan.
 */
export default function LiquidToggle({
  checked = false,
  onChange,
  ariaLabel,
  title,
  size = 'md',
  showThemeIcons = false,
  className = '',
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      title={title || ariaLabel}
      onClick={onChange}
      data-checked={checked ? 'true' : 'false'}
      data-size={size}
      className={`liquid-switch ${className}`}
    >
      {showThemeIcons && (
        <span className="liquid-switch-track-icons" aria-hidden="true">
          <Sun className="h-3.5 w-3.5" />
          <Moon className="h-3.5 w-3.5" />
        </span>
      )}
      <span className="liquid-switch-thumb" aria-hidden="true">
        {showThemeIcons &&
          (checked ? (
            <Moon className="h-3.5 w-3.5" />
          ) : (
            <Sun className="h-3.5 w-3.5" />
          ))}
      </span>
    </button>
  )
}
