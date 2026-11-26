import { useEffect, useRef, useState } from 'react';
import { Accessibility, Minus, Plus } from 'lucide-react';

export interface AccessibilitySettings {
  highContrast: boolean;
  colorFilter: boolean;
  dyslexiaFont: boolean;
  largeCursor: boolean;
  textSpacing: boolean;
  fontSize: number;
}

interface Props {
  settings: AccessibilitySettings;
  onChange: (settings: AccessibilitySettings) => void;
}

export default function AccessibilityMenu({ settings, onChange }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const update = (key: keyof AccessibilitySettings, value: boolean | number) =>
    onChange({ ...settings, [key]: value });

  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  useEffect(() => () => cancelClose(), []);

  return (
    <div
      className="admin-accessibility"
      onMouseEnter={cancelClose}
      onMouseLeave={() => {
        cancelClose();
        closeTimer.current = setTimeout(() => {
          setIsOpen(false);
          closeTimer.current = null;
        }, 400);
      }}
    >
      <details open={isOpen} onToggle={(event) => setIsOpen(event.currentTarget.open)}>
        <summary aria-label="Abrir recursos de acessibilidade">
          <Accessibility size={19} />
        </summary>
        <div className="admin-accessibility-panel">
          <strong>Personalize sua experiência</strong>
          <label><input type="checkbox" checked={settings.highContrast} onChange={(event) => update('highContrast', event.target.checked)} /> Alto contraste</label>
          <label><input type="checkbox" checked={settings.colorFilter} onChange={(event) => update('colorFilter', event.target.checked)} /> Filtro para daltonismo</label>
          <label><input type="checkbox" checked={settings.dyslexiaFont} onChange={(event) => update('dyslexiaFont', event.target.checked)} /> Fonte amigável para dislexia</label>
          <label><input type="checkbox" checked={settings.largeCursor} onChange={(event) => update('largeCursor', event.target.checked)} /> Cursor gigante</label>
          <label><input type="checkbox" checked={settings.textSpacing} onChange={(event) => update('textSpacing', event.target.checked)} /> Mais espaçamento no texto</label>
          <div className="admin-font-control">
            <span>Tamanho da fonte</span>
            <button type="button" aria-label="Diminuir fonte" onClick={() => update('fontSize', Math.max(14, settings.fontSize - 1))}><Minus size={16} /></button>
            <span aria-live="polite">{settings.fontSize}px</span>
            <button type="button" aria-label="Aumentar fonte" onClick={() => update('fontSize', Math.min(22, settings.fontSize + 1))}><Plus size={16} /></button>
          </div>
        </div>
      </details>
    </div>
  );
}
