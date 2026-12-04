export default function Personaje({ feliz }) {
  return (
    <svg className={`personaje ${feliz ? 'feliz' : ''}`} viewBox="0 0 120 110" aria-hidden="true">
      <ellipse className="sombra" cx="56" cy="104" rx="28" ry="4" />
      <g className="cuerpo">
        <path d="M30 100v-8c0-14 11-22 26-22s26 8 26 22v8z" fill="#9b2247" />
        <path d="M49 71l7 10 7-10" fill="#fff" />
        <circle cx="56" cy="43" r="25" fill="#f3c9a5" />
        <path d="M31 41c0-17 11-26 25-26s25 9 25 26c-8-2-13-7-16-12-7 8-20 12-34 12z" fill="#4a2c20" />
        {feliz ? (
          <>
            <path d="M42 47q5-7 10 0M61 47q5-7 10 0" fill="none" stroke="#2b1a14" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M47 53h19q-2 11-9.500 11T47 53z" fill="#6d1f2b" />
            <g fill="#e8837f" opacity=".6"><circle cx="40" cy="54" r="4" /><circle cx="73" cy="54" r="4" /></g>
          </>
        ) : (
          <>
            <g className="ojos" fill="#2b1a14"><circle cx="47" cy="46" r="3" /><circle cx="66" cy="46" r="3" /></g>
            <path d="M50 56q6 5 13 0" fill="none" stroke="#2b1a14" strokeWidth="2.4" strokeLinecap="round" />
          </>
        )}
        <path d="M30 45V40a26 26 0 0152 0v5" fill="none" stroke="#1e5b4f" strokeWidth="4" />
        <rect x="25" y="40" width="9" height="16" rx="4" fill="#1e5b4f" /><rect x="78" y="40" width="9" height="16" rx="4" fill="#1e5b4f" />
        <path d="M30 55q2 12 17 12" fill="none" stroke="#1e5b4f" strokeWidth="3" strokeLinecap="round" />
        <circle cx="49" cy="67" r="3.500" fill="#1e5b4f" />
        {feliz && (
          <g className="brazo">
            <path d="M78 88q15-2 17-20" fill="none" stroke="#9b2247" strokeWidth="9" strokeLinecap="round" />
            <circle cx="95" cy="64" r="7" fill="#f3c9a5" /><path d="M95 60v-9" stroke="#f3c9a5" strokeWidth="5" strokeLinecap="round" />
          </g>
        )}
      </g>
      {feliz ? (
        <g className="confeti">
          <circle cx="14" cy="30" r="3.500" fill="#a57f2c" /><circle cx="104" cy="22" r="3" fill="#9b2247" /><rect x="10" y="64" width="6" height="6" rx="1" fill="#1e5b4f" />
          <path d="M100 38l2.500 5 5.500.8-4 3.800 1 5.400-5-2.600" fill="#e6d194" /><rect x="24" y="9" width="5" height="8" rx="1" fill="#9b2247" /><circle cx="86" cy="7" r="3" fill="#1e5b4f" />
        </g>
      ) : (
        <g className="lupa" fill="none" stroke="#a57f2c" strokeWidth="5" strokeLinecap="round"><circle cx="94" cy="74" r="12" fill="#ffffffb3" /><path d="M103 83l10 10" /></g>
      )}
    </svg>
  );
}
