const URL_RE = /(https?:\/\/[^\s]+)/g;

function esDeMapas(url: string) {
  return /maps\.app\.goo\.gl|goo\.gl\/maps|google\.[a-z.]+\/maps|maps\.google\./i.test(url);
}

export default function TextoConEnlaces({ texto }: { texto: string }) {
  return (
    <>
      {texto.split(URL_RE).map((parte, i) => {
        if (i % 2 === 0) return parte;
        return (
          <a
            key={i}
            href={parte}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#93c5fd', textDecoration: 'underline', wordBreak: 'break-all' }}
          >
            {esDeMapas(parte) ? '📍 Abrir en Google Maps' : parte}
          </a>
        );
      })}
    </>
  );
}
