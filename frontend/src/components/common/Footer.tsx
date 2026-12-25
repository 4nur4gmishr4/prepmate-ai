import { Link } from 'react-router-dom';
export default function Footer() {
  return (
    <footer className="public-footer">
      <span>Roundcraft · Maintained by Anurag Mishra</span>
      <nav aria-label="Footer">
        <Link to="/about">About</Link>
        <Link to="/help">Help</Link>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
      </nav>
    </footer>
  );
}
