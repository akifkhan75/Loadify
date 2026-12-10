'use client';

import React, { ReactNode, useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { routeGate } from '../../lib/route-gate';

interface AppShellProps {
  children: ReactNode;
}

export default function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, activeOrg, organizations, switchOrg, logout, isLoading } = useAuth();
  const gate = routeGate({ pathname, hasUser: !!user, isLoading });
  const [showOrgDropdown, setShowOrgDropdown] = useState(false);
  const [currentTime, setCurrentTime] = useState('');

  // Protected routes require a server-confirmed session; signed-in users skip the auth pages.
  useEffect(() => {
    if (gate === 'redirect-login') router.replace('/login');
    else if (gate === 'redirect-home') router.replace('/');
  }, [gate, router]);

  // Live Pakistan Time clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString('en-PK', {
          timeZone: 'Asia/Karachi',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        }) + ' PKT'
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const navItems = [
    { label: 'Dashboard', href: '/', icon: '📊' },
    { label: 'Shipments', href: '/shipments', icon: '📦' },
    { label: 'Bulk CSV Import', href: '/imports', icon: '📁' },
    { label: 'Recurring Jobs', href: '/recurring', icon: '🔁' },
    { label: 'Saved Locations', href: '/locations', icon: '📍' },
    { label: 'Team & Roles', href: '/team', icon: '👥' },
    { label: 'Billing & Invoices', href: '/billing', icon: '💳' },
  ];

  if (gate === 'loading') {
    return <main aria-busy="true" style={{ minHeight: '100vh' }} />;
  }
  if (gate === 'redirect-login') {
    return null;
  }

  if (pathname === '/login' || pathname === '/signup') {
    return <main>{children}</main>;
  }

  return (
    <div className="app-container">
      {/* Sidebar */}
      <aside
        style={{
          width: '260px',
          background: 'var(--bg-secondary)',
          borderRight: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          position: 'sticky',
          top: 0,
          height: '100vh',
          zIndex: 10,
        }}
      >
        {/* Brand Header */}
        <div
          style={{
            padding: '1.5rem',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <div
            style={{
              width: '38px',
              height: '38px',
              background: 'linear-gradient(135deg, var(--brand-blue), var(--brand-navy))',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '1.25rem',
              color: '#FFFFFF',
              boxShadow: '0 2px 10px var(--brand-blue-glow)',
            }}
          >
            L
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ fontSize: '1.15rem', fontWeight: 800, letterSpacing: '0.05em' }}>
                LOADIFY
              </span>
              <span
                className="badge badge-info"
                style={{ fontSize: '0.65rem', padding: '0.15rem 0.4rem' }}
              >
                BIZ
              </span>
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Pakistan B2B Freight</div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav style={{ padding: '1.25rem 0.75rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.85rem',
                  padding: '0.75rem 1rem',
                  borderRadius: '0.625rem',
                  fontSize: '0.875rem',
                  fontWeight: isActive ? 600 : 500,
                  color: isActive ? '#FFFFFF' : 'var(--text-secondary)',
                  background: isActive ? 'var(--bg-surface)' : 'transparent',
                  border: isActive ? '1px solid rgba(18, 109, 229, 0.4)' : '1px solid transparent',
                  boxShadow: isActive ? '0 2px 8px rgba(0, 0, 0, 0.2)' : 'none',
                  transition: 'all var(--transition-fast)',
                }}
              >
                <span style={{ fontSize: '1.1rem' }}>{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Pakistan Time & System Status */}
        <div
          style={{
            padding: '1rem',
            margin: '0.75rem',
            borderRadius: '0.75rem',
            background: 'rgba(255, 255, 255, 0.02)',
            border: '1px solid var(--border-color)',
            fontSize: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--status-success)', marginBottom: '0.25rem' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--status-success)' }} />
            <span style={{ fontWeight: 600 }}>API Connected</span>
          </div>
          <div style={{ color: 'var(--text-muted)' }}>{currentTime || 'Karachi Time'}</div>
        </div>

        {/* User Footer */}
        <div
          style={{
            padding: '1rem',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', overflow: 'hidden' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: 'var(--brand-blue)',
              }}
            >
              {user?.firstName?.[0] || 'U'}
            </div>
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <div style={{ fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                {user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : user?.mobile || 'Corporate Shipper'}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{user?.mobile || '+92 300 0000000'}</div>
            </div>
          </div>
          <button
            onClick={logout}
            title="Log Out"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              fontSize: '1rem',
              padding: '0.25rem',
            }}
          >
            🚪
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-content">
        {/* Top Header */}
        <header
          style={{
            height: '68px',
            borderBottom: '1px solid var(--border-color)',
            background: 'rgba(11, 17, 30, 0.75)',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 2rem',
            position: 'sticky',
            top: 0,
            zIndex: 9,
          }}
        >
          {/* Organization Switcher */}
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setShowOrgDropdown(!showOrgDropdown)}
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                borderRadius: '0.625rem',
                padding: '0.5rem 0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem',
                cursor: 'pointer',
                color: 'var(--text-primary)',
              }}
            >
              <span style={{ fontSize: '0.9rem' }}>🏢</span>
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: '0.825rem', fontWeight: 600 }}>
                  {activeOrg?.name || 'No organization selected'}
                </div>
                <div style={{ fontSize: '0.675rem', color: 'var(--text-muted)' }}>
                  {activeOrg?.taxId ? `NTN: ${activeOrg.taxId}` : 'NTN not provided'}
                </div>
              </div>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginLeft: '0.25rem' }}>▼</span>
            </button>

            {/* Dropdown Menu */}
            {showOrgDropdown && (
              <div
                style={{
                  position: 'absolute',
                  top: '110%',
                  left: 0,
                  width: '280px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '0.75rem',
                  boxShadow: 'var(--shadow-lg)',
                  padding: '0.5rem',
                  zIndex: 50,
                }}
              >
                <div style={{ padding: '0.4rem 0.6rem', fontSize: '0.725rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Select Organization
                </div>
                {organizations.map((org) => (
                  <div
                    key={org.id}
                    onClick={() => {
                      switchOrg(org.id);
                      setShowOrgDropdown(false);
                    }}
                    style={{
                      padding: '0.6rem',
                      borderRadius: '0.5rem',
                      cursor: 'pointer',
                      background: org.id === activeOrg?.id ? 'var(--bg-surface)' : 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.825rem', fontWeight: 600 }}>{org.name}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Role: {org.role}</div>
                    </div>
                    {org.id === activeOrg?.id && <span style={{ color: 'var(--brand-blue)' }}>✓</span>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Action Header Items */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <Link href="/shipments" className="btn btn-primary btn-sm">
              <span>+</span> New Shipment
            </Link>
            <Link href="/imports" className="btn btn-secondary btn-sm">
              <span>📁</span> Bulk CSV Upload
            </Link>
          </div>
        </header>

        {/* Content Body */}
        <div className="content-body">{children}</div>
      </div>
    </div>
  );
}
