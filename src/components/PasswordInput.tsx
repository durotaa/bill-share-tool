import { useId, useState } from 'react'

export function PasswordInput({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const id = useId()
  const [shown, setShown] = useState(false)

  return (
    <div className="field">
      <label htmlFor={id}>Password</label>
      <div className="password">
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          aria-label={shown ? 'Hide password' : 'Show password'}
          title={shown ? 'Hide password' : 'Show password'}
          // Keeps the phone keyboard open and the cursor where it was.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setShown(!shown)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6" />
            {shown && <path d="M4 4l16 16" />}
          </svg>
        </button>
      </div>
    </div>
  )
}
