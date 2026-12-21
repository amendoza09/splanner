import { Link } from "react-router-dom";
import { showWebsite } from "../platform";
import logo from "../assets/splanner-logo.png";

const Header = () => {
  if (!showWebsite) return null;

  return (
    <header className="border-b border-gray-100">
      <div className="flex items-center justify-between px-6 py-3 max-w-3xl mx-auto w-full">
        <Link
          to="/"
          className="flex items-center transition-transform duration-150 active:scale-95"
          style={{ transitionTimingFunction: "var(--ease-out)" }}
        >
          <img src={logo} alt="Splanner" className="h-20 object-contain" />
        </Link>
        <nav className="flex items-center gap-3">
          <Link
            to="/app"
            className="btn-pill btn-pill-outline px-5 h-10 border border-gray-300 text-sm text-gray-700"
          >
            Join Group
          </Link>
          <Link
            to="/app"
            state={{ autoCreate: true }}
            className="btn-pill btn-pill-fill px-5 h-10 text-sm text-white"
            style={{ backgroundColor: "var(--red)" }}
          >
            Create Group
          </Link>
        </nav>
      </div>
    </header>
  );
};

export default Header;
