import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import { useTheme } from "../theme";

export default function Header() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="site-header">
      <div className="container bar">
        <Link to="/" className="brand" aria-label="Krikbuzz Live home">
          Krik<span>buzz</span> Live
        </Link>

        <button
          className="icon-btn menu-btn"
          aria-expanded={open}
          aria-controls="main-nav"
          aria-label="Menu"
          onClick={() => setOpen((o) => !o)}
        >
          <span aria-hidden="true">{open ? "✕" : "☰"}</span>
        </button>

        <nav id="main-nav" className={open ? "nav open" : "nav"} aria-label="Main">
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/match/demo">
            <span className="live-dot" aria-hidden="true" /> Live
          </NavLink>
          <NavLink to="/matches">Matches</NavLink>
          <NavLink to="/tournaments">Tournaments</NavLink>
          <NavLink to="/news">News</NavLink>
          {user?.role === "admin" && <NavLink to="/admin">Admin</NavLink>}
        </nav>

        <div className="actions">
          <button
            className="icon-btn"
            onClick={toggle}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={theme === "dark" ? "Light theme" : "Dark theme"}
          >
            <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
          </button>
          {user ? (
            <div className="who">
              <Link to="/account" className="who-name" title="My account">{user.name}</Link>
              <span className={user.role === "admin" ? "tag admin" : "tag"}>{user.role}</span>
              <button className="hbtn" onClick={logout}>
                Log out
              </button>
            </div>
          ) : (
            <>
              <Link to="/login" className="hbtn">
                Sign in
              </Link>
              <Link to="/login?mode=signup" className="hbtn solid">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
