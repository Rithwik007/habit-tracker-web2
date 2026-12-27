import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function PasswordField({ label, ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <label>{label}
      <span className="password-field">
        <input className="field" type={visible ? 'text' : 'password'} required {...props} />
        <button type="button" className="icon-btn" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
      </span>
    </label>
  );
}
