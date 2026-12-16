export default function Footer({ isHome = false }) {
  return (
    <footer className={isHome ? undefined : 'site-footer'}>
      <div className="footer-bottom">
        <p className="footer-copyright">
          &copy; 2026 Iloilo National High School Supreme Secondary Learner Government.
        </p>
        <p className="developer-credit">
          Developed by{' '}
          <a
            href="https://www.facebook.com/share/1DaUX4ZrX3/"
            target="_blank"
            rel="noreferrer"
          >
            Edrome Charles Otocan
          </a>
          ,{' '}
          <a
            href="https://www.facebook.com/share/1KDmtjhWyM/"
            target="_blank"
            rel="noreferrer"
          >
            Andrei Emanuelle Jalbuena
          </a>
          ,{' '}
          <a
            href="https://www.facebook.com/share/17p2bDWAKZ/"
            target="_blank"
            rel="noreferrer"
          >
            John Cedric Aristoki
          </a>
          , and{' '}
          <a
            href="https://www.facebook.com/share/18xpDPXwkV/"
            target="_blank"
            rel="noreferrer"
          >
            Kristoff Ryx Oton
          </a>
        </p>
      </div>
    </footer>
  );
}
