import React from 'react';
import { BrowserProvider } from './context/BrowserContext';
import TabBar from './components/TabBar';
import NavigationBar from './components/NavigationBar';
import BookmarksBar from './components/BookmarksBar';
import WebviewContainer from './components/WebviewContainer';
import SidePanel from './components/SidePanel';
import SettingsModal from './components/SettingsModal';
import HistoryModal from './components/HistoryModal';
import BookmarksModal from './components/BookmarksModal';
import ProfileModal from './components/ProfileModal';
import DownloadsModal from './components/DownloadsModal';
import FindInPage from './components/FindInPage';
import AuthModal from './components/AuthModal';

export default function App() {
  return (
    <BrowserProvider>
      <div
        style={{
          width: '100vw',
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background: 'var(--bg-base)'
        }}
      >
        {/* Top Browser Chrome Bar */}
        <TabBar />
        <NavigationBar />
        <BookmarksBar />

        {/* Viewport Area with Split Layout for AI Sidebar */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            overflow: 'hidden',
            position: 'relative'
          }}
        >
          {/* Floating Chrome-style Find in Page Bar */}
          <FindInPage />

          {/* Main Web Viewport (75% or full width when sidebar closed) */}
          <WebviewContainer />

          {/* AI Side Panel (25% split layout as per system architecture) */}
          <SidePanel />
        </div>

        {/* Application Modals */}
        <SettingsModal />
        <HistoryModal />
        <BookmarksModal />
        <DownloadsModal />
        <ProfileModal />
        <AuthModal />
      </div>
    </BrowserProvider>
  );
}
