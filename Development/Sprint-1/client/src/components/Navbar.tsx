/**
 * Top navigation bar shown on every page.
 * Shows different links depending on whether the user is logged in and their role.
 */
import { Link } from 'react-router-dom';
import { User } from '../types';

interface Props {
  user: User | null;
  onLogout: () => void;
}

function Navbar({ user, onLogout }: Readonly<Props>) {
  return (
    <nav className="navbar">
      <Link to="/" className="brand">PSIB</Link>
      {user ? (
        <>
          <Link to="/dashboard">Dashboard</Link>
          {user.role === 'founder' && <Link to="/profile">My Profile</Link>}
          {user.role === 'founder' && <Link to="/data-room">Data Room</Link>}
          {user.role === 'founder' && <Link to="/readiness">Readiness</Link>}
          {user.role === 'founder' && <Link to="/apply">Programs</Link>}
          {user.role === 'founder' && <Link to="/access">Access</Link>}
          {user.role === 'incubator' && <Link to="/programs">Programs</Link>}
          {user.role === 'incubator' && <Link to="/investor-network">Investor Network</Link>}
          {(user.role === 'investor' || user.role === 'incubator') && <Link to="/startups">Shared Startups</Link>}
          {user.role === 'admin' && <Link to="/admin/users">Approve Accounts</Link>}
          {user.role === 'admin' && <Link to="/admin/quarantine">Quarantined Files</Link>}
          {user.role === 'admin' && <Link to="/admin/disputes">Disputes</Link>}
          {user.role === 'admin' && <Link to="/admin/audit">Audit Log</Link>}
          <span className="nav-user">{user.fullName} ({user.role})</span>
          <button type="button" className="nav-button" onClick={onLogout}>Logout</button>
        </>
      ) : (
        <>
          <Link to="/login">Login</Link>
          <Link to="/register">Register</Link>
        </>
      )}
    </nav>
  );
}

export default Navbar;
