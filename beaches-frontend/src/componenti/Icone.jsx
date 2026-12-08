// Icone SVG. Sono decorative (aria-hidden): accanto c'è sempre un testo equivalente.

const comune = { width: 20, height: 20, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: 'false' };

export function IconaStato({ livello }) {
  switch (livello) {
    case 'ottima':
      return (
        <svg {...comune}>
          <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'attenzione':
      return (
        <svg {...comune}>
          <path d="M12 3L2 20h20L12 3z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 9v5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="12" cy="17" r="1.3" fill="currentColor" />
        </svg>
      );
    case 'sconsigliata':
      return (
        <svg {...comune}>
          <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M8 8l8 8M16 8l-8 8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg {...comune}>
          <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.6v.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="12" cy="17.2" r="1.3" fill="currentColor" />
        </svg>
      );
  }
}

// Freccia del vento. `gradi` è la direzione DA CUI soffia (convenzione meteo):
// la freccia punta verso dove il vento va, quindi è ruotata di gradi + 180.
export function FrecciaVento({ gradi, dimensione = 28 }) {
  if (typeof gradi !== 'number') return null;
  return (
    <svg
      className="freccia-vento"
      width={dimensione}
      height={dimensione}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      style={{ transform: `rotate(${(gradi + 180) % 360}deg)` }}
      data-rotazione={(gradi + 180) % 360}
    >
      <path d="M12 2l6 9h-4.2v11h-3.6V11H6l6-9z" fill="currentColor" />
    </svg>
  );
}
