import React, { useState } from 'react';
import { useBrowser } from '../context/BrowserContext';
import {
  X,
  Search,
  Trash2,
  Download,
  Folder,
  File,
  FileText,
  FileCode,
  FileArchive,
  FileImage,
  FileVideo,
  FileAudio,
  Play,
  Pause,
  RotateCw,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Clock
} from 'lucide-react';

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 1 ? 1 : 0)} ${units[i]}`;
}

function formatSpeed(bytesPerSec) {
  if (!bytesPerSec || bytesPerSec <= 0) return '';
  return `${formatBytes(bytesPerSec)}/s`;
}

function getFileIcon(filename = '', mimeType = '') {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico'].includes(ext) || mimeType.startsWith('image/')) {
    return <FileImage size={22} color="#38bdf8" />;
  }
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'].includes(ext) || mimeType.includes('zip') || mimeType.includes('compressed')) {
    return <FileArchive size={22} color="#f59e0b" />;
  }
  if (['js', 'jsx', 'ts', 'tsx', 'html', 'css', 'json', 'py', 'java', 'c', 'cpp', 'rs', 'go'].includes(ext)) {
    return <FileCode size={22} color="#a855f7" />;
  }
  if (['mp4', 'mkv', 'mov', 'webm', 'avi'].includes(ext) || mimeType.startsWith('video/')) {
    return <FileVideo size={22} color="#ec4899" />;
  }
  if (['mp3', 'wav', 'ogg', 'flac', 'm4a'].includes(ext) || mimeType.startsWith('audio/')) {
    return <FileAudio size={22} color="#10b981" />;
  }
  if (['pdf', 'doc', 'docx', 'txt', 'rtf', 'odt', 'csv', 'xlsx'].includes(ext) || mimeType.includes('pdf')) {
    return <FileText size={22} color="#6366f1" />;
  }
  return <File size={22} color="var(--text-secondary)" />;
}

export default function DownloadsModal() {
  const {
    isDownloadsOpen,
    setIsDownloadsOpen,
    downloads,
    pauseDownload,
    resumeDownload,
    cancelDownload,
    openDownloadedFile,
    showInFolder,
    clearDownloads,
    removeDownloadItem
  } = useBrowser();

  const [searchQuery, setSearchQuery] = useState('');

  if (!isDownloadsOpen) return null;

  const filteredDownloads = downloads.filter((item) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (item.filename && item.filename.toLowerCase().includes(q)) ||
      (item.url && item.url.toLowerCase().includes(q))
    );
  });

  const handleOpenFolder = async (path) => {
    if (showInFolder) {
      await showInFolder(path);
    }
  };

  const handleOpenFile = async (path) => {
    if (openDownloadedFile && path) {
      await openDownloadedFile(path);
    }
  };

  const handleOpenDefaultDownloads = async () => {
    if (window.electronAPI?.getDownloadsPath) {
      const defaultPath = await window.electronAPI.getDownloadsPath();
      if (defaultPath && showInFolder) {
        await showInFolder(defaultPath);
      }
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'var(--bg-modal-backdrop)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 200
      }}
      onClick={() => setIsDownloadsOpen(false)}
    >
      <div
        className="glass-panel animate-scale-up"
        style={{
          width: '740px',
          height: '560px',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: 'var(--shadow-modal)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-chrome)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Download size={20} color="var(--accent-primary)" />
            <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Downloads
            </h2>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              ({filteredDownloads.length} {filteredDownloads.length === 1 ? 'file' : 'files'})
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={handleOpenDefaultDownloads}
              className="btn-secondary"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                fontSize: '12px',
                borderRadius: '8px',
                cursor: 'pointer'
              }}
              title="Open Downloads Folder in File Explorer"
            >
              <Folder size={14} />
              <span>Downloads Folder</span>
            </button>

            {downloads.length > 0 && (
              <button
                onClick={() => {
                  if (confirm('Clear download history? Files on your computer will not be deleted.')) {
                    clearDownloads();
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  color: '#ef4444',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 500,
                  cursor: 'pointer'
                }}
                title="Clear download records"
              >
                <Trash2 size={13} />
                <span>Clear List</span>
              </button>
            )}

            <button
              className="btn-icon"
              onClick={() => setIsDownloadsOpen(false)}
              title="Close (Esc)"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div
          style={{
            padding: '12px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)'
          }}
        >
          <div style={{ position: 'relative' }}>
            <Search
              size={15}
              color="var(--text-muted)"
              style={{ position: 'absolute', left: '12px', top: '10px' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search downloaded files..."
              className="input-field"
              style={{ paddingLeft: '36px' }}
              autoFocus
            />
          </div>
        </div>

        {/* Downloads List */}
        <div
          style={{
            flex: 1,
            padding: '16px 20px',
            overflowY: 'auto',
            background: 'var(--bg-surface)'
          }}
        >
          {filteredDownloads.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '70px 0',
                color: 'var(--text-muted)'
              }}
            >
              <Download size={40} style={{ marginBottom: '14px', opacity: 0.25 }} />
              <p style={{ fontSize: '15px', fontWeight: 500 }}>No downloads yet</p>
              <p style={{ fontSize: '12px', marginTop: '6px', opacity: 0.7 }}>
                Files you download from websites will appear here
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {filteredDownloads.map((item) => {
                const isProgressing = item.state === 'progressing';
                const isCompleted = item.state === 'completed';
                const isCancelled = item.state === 'cancelled';
                const isInterrupted = item.state === 'interrupted';
                const isPaused = item.isPaused;

                const percent =
                  item.totalBytes > 0
                    ? Math.min(100, Math.round((item.receivedBytes / item.totalBytes) * 100))
                    : 0;

                return (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '14px',
                      padding: '12px 16px',
                      background: 'var(--bg-card)',
                      borderRadius: '12px',
                      border: '1px solid var(--border-subtle)',
                      transition: 'border-color 0.15s ease'
                    }}
                  >
                    {/* File Icon */}
                    <div
                      style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: '10px',
                        background: 'var(--bg-chrome)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      {getFileIcon(item.filename, item.mimeType)}
                    </div>

                    {/* Info & Progress */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          marginBottom: '4px'
                        }}
                      >
                        <span
                          style={{
                            fontSize: '13px',
                            fontWeight: 600,
                            color: 'var(--text-primary)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: '420px'
                          }}
                          title={item.filename}
                        >
                          {item.filename || 'download'}
                        </span>

                        {/* Status Badge */}
                        {isCompleted && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: 500,
                              color: '#10b981',
                              background: 'rgba(16, 185, 129, 0.12)',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              flexShrink: 0
                            }}
                          >
                            <CheckCircle2 size={12} />
                            Completed
                          </span>
                        )}

                        {isProgressing && !isPaused && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: 500,
                              color: 'var(--accent-primary)',
                              background: 'rgba(99, 102, 241, 0.12)',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              flexShrink: 0
                            }}
                          >
                            <span
                              style={{
                                width: '6px',
                                height: '6px',
                                borderRadius: '50%',
                                background: 'var(--accent-primary)',
                                animation: 'pulse 1.5s infinite'
                              }}
                            />
                            {percent > 0 ? `${percent}%` : 'Downloading...'}
                          </span>
                        )}

                        {isProgressing && isPaused && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: 500,
                              color: '#f59e0b',
                              background: 'rgba(245, 158, 11, 0.12)',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              flexShrink: 0
                            }}
                          >
                            <Pause size={11} />
                            Paused
                          </span>
                        )}

                        {isCancelled && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: 500,
                              color: 'var(--text-muted)',
                              background: 'rgba(148, 163, 184, 0.12)',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              flexShrink: 0
                            }}
                          >
                            <XCircle size={12} />
                            Cancelled
                          </span>
                        )}

                        {isInterrupted && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: 500,
                              color: '#ef4444',
                              background: 'rgba(239, 68, 68, 0.12)',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              flexShrink: 0
                            }}
                          >
                            <AlertCircle size={12} />
                            Failed
                          </span>
                        )}
                      </div>

                      {/* Progress Bar (when downloading) */}
                      {isProgressing && (
                        <div
                          style={{
                            width: '100%',
                            height: '6px',
                            background: 'var(--border-subtle)',
                            borderRadius: '3px',
                            overflow: 'hidden',
                            margin: '6px 0'
                          }}
                        >
                          <div
                            style={{
                              width: `${percent}%`,
                              height: '100%',
                              background: isPaused
                                ? '#f59e0b'
                                : 'linear-gradient(90deg, #6366f1, #38bdf8)',
                              borderRadius: '3px',
                              transition: 'width 0.2s ease'
                            }}
                          />
                        </div>
                      )}

                      {/* Sub-text: Bytes, Speed, URL */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          fontSize: '11px',
                          color: 'var(--text-muted)',
                          marginTop: '2px'
                        }}
                      >
                        {isProgressing ? (
                          <>
                            <span>
                              {formatBytes(item.receivedBytes)} of{' '}
                              {item.totalBytes > 0 ? formatBytes(item.totalBytes) : 'unknown size'}
                            </span>
                            {item.speed > 0 && <span>• {formatSpeed(item.speed)}</span>}
                          </>
                        ) : (
                          <span>{formatBytes(item.totalBytes || item.receivedBytes)}</span>
                        )}

                        {item.url && (
                          <span
                            style={{
                              maxWidth: '220px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                            title={item.url}
                          >
                            • {new URL(item.url).hostname || item.url}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      {/* Active Download Controls */}
                      {isProgressing && (
                        <>
                          {isPaused ? (
                            <button
                              className="btn-icon"
                              onClick={() => resumeDownload(item.id)}
                              title="Resume download"
                              style={{ color: '#10b981' }}
                            >
                              <Play size={15} />
                            </button>
                          ) : (
                            <button
                              className="btn-icon"
                              onClick={() => pauseDownload(item.id)}
                              title="Pause download"
                              style={{ color: '#f59e0b' }}
                            >
                              <Pause size={15} />
                            </button>
                          )}
                          <button
                            className="btn-icon"
                            onClick={() => cancelDownload(item.id)}
                            title="Cancel download"
                            style={{ color: '#ef4444' }}
                          >
                            <X size={15} />
                          </button>
                        </>
                      )}

                      {/* Completed File Actions */}
                      {isCompleted && item.savePath && (
                        <>
                          <button
                            className="btn-secondary"
                            onClick={() => handleOpenFile(item.savePath)}
                            style={{
                              padding: '5px 10px',
                              fontSize: '11px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              borderRadius: '6px',
                              cursor: 'pointer'
                            }}
                            title="Open downloaded file"
                          >
                            <ExternalLink size={12} />
                            <span>Open</span>
                          </button>
                          <button
                            className="btn-icon"
                            onClick={() => handleOpenFolder(item.savePath)}
                            title="Show in folder"
                          >
                            <Folder size={15} />
                          </button>
                        </>
                      )}

                      {/* Remove item from list */}
                      {!isProgressing && (
                        <button
                          className="btn-icon"
                          onClick={() => removeDownloadItem(item.id)}
                          title="Remove from list"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
