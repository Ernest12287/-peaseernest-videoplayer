// @peaseernest/videoplayer
// Main library file - src/index.js

import videojs from 'video.js';
import Hls from 'hls.js';
import 'video.js/dist/video-js.css';

class PeaseErnestPlayer {
  constructor() {
    this.players = new Map();
    this.version = '1.0.0';
    this.contextMenus = new Map();
  }

  /**
   * Initialize all video players on the page
   * @param {Object} config - Configuration object
   */
  init(config = {}) {
    if (!config.sourceUrl) {
      console.error('[@peaseernest/videoplayer] sourceUrl is required in config');
      return;
    }

    const targetElements = document.querySelectorAll('[data-videoplayer]');
    
    if (targetElements.length === 0) {
      console.warn('[@peaseernest/videoplayer] No elements found with data-videoplayer attribute');
      return;
    }

    targetElements.forEach(containerEl => {
      const playerId = containerEl.getAttribute('data-videoplayer') || 'default';
      const uniqueId = `peaseernest-${playerId}-${Date.now()}`;
      
      this.injectAndSetup(containerEl, uniqueId, config);
    });
  }

  injectAndSetup(containerEl, videoId, config) {
    const videoHTML = `
      <video
        id="${videoId}"
        class="video-js vjs-default-skin vjs-big-play-centered"
        playsinline
      >
      </video>
    `;
    
    containerEl.innerHTML = videoHTML;
    containerEl.style.position = 'relative';
    
    const videoElement = document.getElementById(videoId);
    
    if (!videoElement) {
      console.error(`[@peaseernest/videoplayer] Failed to inject video element ${videoId}`);
      return;
    }

    this.initializePlayer(videoElement, videoId, config, containerEl);
  }

  initializePlayer(videoElement, videoId, config, containerEl) {
    const videoJsOptions = {
      controls: true,
      autoplay: config.autoplay || false,
      preload: 'auto',
      fluid: true,
      responsive: true,
      playbackRates: [0.5, 0.75, 1, 1.25, 1.5, 2],
      controlBar: {
        children: [
          'playToggle',
          'volumePanel',
          'currentTimeDisplay',
          'timeDivider',
          'durationDisplay',
          'progressControl',
          'remainingTimeDisplay',
          'playbackRateMenuButton',
          'chaptersButton',
          'subtitlesButton',
          'captionsButton',
          'audioTrackButton',
          'pictureInPictureToggle',
          'fullscreenToggle'
        ],
        volumePanel: {
          inline: false
        }
      }
    };

    const player = videojs(videoElement, videoJsOptions, function onPlayerReady() {
      const playerInstance = this;

      // Setup HLS streaming
      if (config.stream && config.sourceUrl.includes('.m3u8')) {
        setupHLS(playerInstance, videoElement, config);
      } else {
        playerInstance.src({
          src: config.sourceUrl,
          type: config.stream ? 'application/x-mpegURL' : 'video/mp4'
        });
      }

      // Setup captions
      if (config.captions && config.captionLink) {
        playerInstance.addRemoteTextTrack({
          kind: 'subtitles',
          label: 'English',
          srclang: 'en',
          src: config.captionLink,
          default: true
        }, false);
      }

      // Add custom controls
      addCustomControls(playerInstance, videoElement, config, containerEl);
      
      // Setup keyboard shortcuts
      setupKeyboardShortcuts(playerInstance, videoElement, config);
      
      // Setup context menu
      setupContextMenu(playerInstance, videoElement, containerEl, config);
      
      // Setup theater mode
      setupTheaterMode(playerInstance, containerEl, config);

      // Store player instance
      this.players.set(videoId, playerInstance);
    }.bind(this));

    function setupHLS(player, videoEl, cfg) {
      if (Hls.isSupported()) {
        const hlsConfig = {
          maxBufferLength: (cfg.buffering || 60),
          maxMaxBufferLength: 600,
          maxBufferSize: (cfg.buffering || 60) * 1024 * 1024,
          maxBufferHole: 0.5,
          lowLatencyMode: false,
          backBufferLength: 90
        };

        const hls = new Hls(hlsConfig);
        hls.loadSource(cfg.sourceUrl);
        hls.attachMedia(videoEl);
        
        hls.on(Hls.Events.MANIFEST_PARSED, function() {
          console.log('[@peaseernest/videoplayer] HLS manifest loaded');
        });

        hls.on(Hls.Events.ERROR, function(event, data) {
          if (data.fatal) {
            switch(data.type) {
              case Hls.ErrorTypes.NETWORK_ERROR:
                console.error('[@peaseernest/videoplayer] Network error, recovering...');
                hls.startLoad();
                break;
              case Hls.ErrorTypes.MEDIA_ERROR:
                console.error('[@peaseernest/videoplayer] Media error, recovering...');
                hls.recoverMediaError();
                break;
              default:
                console.error('[@peaseernest/videoplayer] Fatal error');
                hls.destroy();
                break;
            }
          }
        });

        player.hls = hls;
        
      } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
        player.src({
          src: cfg.sourceUrl,
          type: 'application/x-mpegURL'
        });
      }
    }

    function addCustomControls(player, videoEl, config, container) {
      // Add brightness control
      const brightnessButton = player.controlBar.addChild('button', {
        className: 'vjs-brightness-button vjs-control vjs-button'
      });
      brightnessButton.el().innerHTML = '<span class="vjs-icon-placeholder">☀️</span>';
      brightnessButton.el().title = 'Brightness';
      
      let brightnessValue = 100;
      brightnessButton.on('click', function() {
        const brightness = prompt('Enter brightness (0-200):', brightnessValue);
        if (brightness !== null) {
          brightnessValue = Math.max(0, Math.min(200, parseInt(brightness) || 100));
          videoEl.style.filter = `brightness(${brightnessValue}%)`;
        }
      });

      // Add theater mode button
      const theaterButton = player.controlBar.addChild('button', {
        className: 'vjs-theater-button vjs-control vjs-button'
      });
      theaterButton.el().innerHTML = '<span class="vjs-icon-placeholder">🎬</span>';
      theaterButton.el().title = 'Theater Mode';
      
      theaterButton.on('click', function() {
        container.classList.toggle('theater-mode');
        if (container.classList.contains('theater-mode')) {
          container.style.width = '100vw';
          container.style.height = '85vh';
          container.style.margin = '0';
          container.style.maxWidth = '100%';
        } else {
          container.style.width = '';
          container.style.height = '';
          container.style.margin = '';
          container.style.maxWidth = '';
        }
      });

      // Add loop button
      const loopButton = player.controlBar.addChild('button', {
        className: 'vjs-loop-button vjs-control vjs-button'
      });
      loopButton.el().innerHTML = '<span class="vjs-icon-placeholder">🔁</span>';
      loopButton.el().title = 'Loop';
      
      loopButton.on('click', function() {
        player.loop(!player.loop());
        loopButton.el().style.color = player.loop() ? '#4CAF50' : '';
      });

      // Quality selector for HLS
      if (config.stream && player.hls) {
        const qualityButton = player.controlBar.addChild('button', {
          className: 'vjs-quality-button vjs-control vjs-button'
        });
        qualityButton.el().innerHTML = '<span class="vjs-icon-placeholder">⚙️</span>';
        qualityButton.el().title = 'Quality';
        
        qualityButton.on('click', function() {
          alert('Quality selector - Auto quality enabled');
        });
      }
    }

    function setupKeyboardShortcuts(player, videoEl, config) {
      const shortcuts = config.shortcuts || {
        playPause: ' ',
        seekForward: 'ArrowRight',
        seekBackward: 'ArrowLeft',
        volumeUp: 'ArrowUp',
        volumeDown: 'ArrowDown',
        mute: 'm',
        fullscreen: 'f',
        theater: 't',
        seekForwardAmount: 10,
        seekBackwardAmount: 10
      };

      videoEl.addEventListener('keydown', function(e) {
        // Prevent default for our shortcuts
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'm', 'f', 't', 'k'].includes(e.key)) {
          e.preventDefault();
        }

        switch(e.key) {
          case shortcuts.playPause:
          case 'k':
            if (player.paused()) {
              player.play();
            } else {
              player.pause();
            }
            break;
            
          case shortcuts.seekForward:
            player.currentTime(player.currentTime() + (shortcuts.seekForwardAmount || 10));
            showSeekOverlay(videoEl, `+${shortcuts.seekForwardAmount || 10}s`);
            break;
            
          case shortcuts.seekBackward:
            player.currentTime(player.currentTime() - (shortcuts.seekBackwardAmount || 10));
            showSeekOverlay(videoEl, `-${shortcuts.seekBackwardAmount || 10}s`);
            break;
            
          case shortcuts.volumeUp:
            player.volume(Math.min(1, player.volume() + 0.1));
            showVolumeOverlay(videoEl, Math.round(player.volume() * 100));
            break;
            
          case shortcuts.volumeDown:
            player.volume(Math.max(0, player.volume() - 0.1));
            showVolumeOverlay(videoEl, Math.round(player.volume() * 100));
            break;
            
          case shortcuts.mute:
            player.muted(!player.muted());
            break;
            
          case shortcuts.fullscreen:
            if (player.isFullscreen()) {
              player.exitFullscreen();
            } else {
              player.requestFullscreen();
            }
            break;
            
          case shortcuts.theater:
          case 't':
            const container = videoEl.closest('[data-videoplayer]');
            if (container) {
              container.classList.toggle('theater-mode');
              if (container.classList.contains('theater-mode')) {
                container.style.width = '100vw';
                container.style.height = '85vh';
                container.style.margin = '0';
                container.style.maxWidth = '100%';
              } else {
                container.style.width = '';
                container.style.height = '';
                container.style.margin = '';
                container.style.maxWidth = '';
              }
            }
            break;
            
          case 'j':
            player.currentTime(player.currentTime() - 10);
            showSeekOverlay(videoEl, '-10s');
            break;
            
          case 'l':
            player.currentTime(player.currentTime() + 10);
            showSeekOverlay(videoEl, '+10s');
            break;
            
          case '0':
          case '1':
          case '2':
          case '3':
          case '4':
          case '5':
          case '6':
          case '7':
          case '8':
          case '9':
            const percent = parseInt(e.key) * 10;
            player.currentTime((player.duration() * percent) / 100);
            break;
        }
      });

      // Make video element focusable for keyboard shortcuts
      videoEl.setAttribute('tabindex', '0');
      videoEl.focus();
    }

    function showSeekOverlay(videoEl, text) {
      const overlay = document.createElement('div');
      overlay.className = 'peaseernest-seek-overlay';
      overlay.textContent = text;
      overlay.style.cssText = `
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: rgba(0, 0, 0, 0.8);
        color: white;
        padding: 15px 25px;
        border-radius: 8px;
        font-size: 24px;
        font-weight: bold;
        pointer-events: none;
        z-index: 9999;
      `;
      
      videoEl.parentElement.appendChild(overlay);
      setTimeout(() => overlay.remove(), 500);
    }

    function showVolumeOverlay(videoEl, volume) {
      const overlay = document.createElement('div');
      overlay.className = 'peaseernest-volume-overlay';
      overlay.textContent = `🔊 ${volume}%`;
      overlay.style.cssText = `
        position: absolute;
        top: 20px;
        right: 20px;
        background: rgba(0, 0, 0, 0.8);
        color: white;
        padding: 10px 20px;
        border-radius: 8px;
        font-size: 16px;
        pointer-events: none;
        z-index: 9999;
      `;
      
      videoEl.parentElement.appendChild(overlay);
      setTimeout(() => overlay.remove(), 500);
    }

    function setupContextMenu(player, videoEl, container, config) {
      const contextMenu = document.createElement('div');
      contextMenu.className = 'peaseernest-context-menu';
      contextMenu.style.cssText = `
        display: none;
        position: absolute;
        background: #1e1e1e;
        color: white;
        border: 1px solid #333;
        border-radius: 4px;
        padding: 8px 0;
        min-width: 180px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.5);
        z-index: 10000;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 14px;
      `;

      const menuItems = [
        { 
          label: 'Loop', 
          action: () => {
            player.loop(!player.loop());
            alert(`Loop ${player.loop() ? 'enabled' : 'disabled'}`);
          }
        },
        { 
          label: 'Speed', 
          submenu: [
            { label: '0.5x', action: () => player.playbackRate(0.5) },
            { label: '0.75x', action: () => player.playbackRate(0.75) },
            { label: 'Normal', action: () => player.playbackRate(1) },
            { label: '1.25x', action: () => player.playbackRate(1.25) },
            { label: '1.5x', action: () => player.playbackRate(1.5) },
            { label: '2x', action: () => player.playbackRate(2) }
          ]
        },
        { label: 'separator' },
        { 
          label: 'Copy Video URL', 
          action: () => {
            navigator.clipboard.writeText(config.sourceUrl);
            alert('Video URL copied to clipboard');
          }
        },
        { 
          label: 'Copy Current Time', 
          action: () => {
            const time = Math.floor(player.currentTime());
            navigator.clipboard.writeText(`${time}s`);
            alert(`Current time (${time}s) copied`);
          }
        },
        { label: 'separator' },
        { 
          label: 'Stats for Nerds', 
          action: () => {
            const stats = `
Video Stats:
Duration: ${Math.floor(player.duration())}s
Current Time: ${Math.floor(player.currentTime())}s
Buffered: ${player.bufferedPercent() * 100}%
Volume: ${Math.round(player.volume() * 100)}%
Playback Rate: ${player.playbackRate()}x
Resolution: ${player.videoWidth()}x${player.videoHeight()}
            `.trim();
            alert(stats);
          }
        },
        { label: 'separator' },
        { 
          label: 'About PeaseErnest Player v' + this.version, 
          action: () => {
            alert('PeaseErnest Video Player v' + this.version + '\nA complete video player with HLS streaming');
          }
        }
      ];

      menuItems.forEach(item => {
        if (item.label === 'separator') {
          const separator = document.createElement('div');
          separator.style.cssText = 'height: 1px; background: #333; margin: 4px 0;';
          contextMenu.appendChild(separator);
        } else if (item.submenu) {
          const menuItem = document.createElement('div');
          menuItem.textContent = item.label + ' ▶';
          menuItem.style.cssText = `
            padding: 8px 16px;
            cursor: pointer;
            user-select: none;
          `;
          menuItem.addEventListener('mouseenter', () => {
            menuItem.style.background = '#333';
          });
          menuItem.addEventListener('mouseleave', () => {
            menuItem.style.background = 'transparent';
          });
          menuItem.addEventListener('click', () => {
            const submenuOptions = item.submenu.map(sub => sub.label).join('\n');
            const choice = prompt(`Select speed:\n${submenuOptions}`);
            const selected = item.submenu.find(sub => sub.label.toLowerCase() === choice?.toLowerCase());
            if (selected) selected.action();
            contextMenu.style.display = 'none';
          });
          contextMenu.appendChild(menuItem);
        } else {
          const menuItem = document.createElement('div');
          menuItem.textContent = item.label;
          menuItem.style.cssText = `
            padding: 8px 16px;
            cursor: pointer;
            user-select: none;
          `;
          menuItem.addEventListener('mouseenter', () => {
            menuItem.style.background = '#333';
          });
          menuItem.addEventListener('mouseleave', () => {
            menuItem.style.background = 'transparent';
          });
          menuItem.addEventListener('click', () => {
            item.action();
            contextMenu.style.display = 'none';
          });
          contextMenu.appendChild(menuItem);
        }
      });

      container.appendChild(contextMenu);

      videoEl.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        
        const rect = container.getBoundingClientRect();
        contextMenu.style.display = 'block';
        contextMenu.style.left = (e.clientX - rect.left) + 'px';
        contextMenu.style.top = (e.clientY - rect.top) + 'px';
      });

      document.addEventListener('click', () => {
        contextMenu.style.display = 'none';
      });

      this.contextMenus.set(videoId, contextMenu);
    }

    function setupTheaterMode(player, container, config) {
      // Theater mode is handled by keyboard shortcut and button
      // Additional setup can be added here if needed
    }
  }

  getPlayer(playerId) {
    return this.players.get(playerId);
  }

  destroy() {
    this.players.forEach((player, id) => {
      if (player.hls) {
        player.hls.destroy();
      }
      player.dispose();
    });
    this.players.clear();
    this.contextMenus.clear();
  }
}

const peaseErnestPlayer = new PeaseErnestPlayer();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = peaseErnestPlayer;
}

if (typeof define === 'function' && define.amd) {
  define(function() { return peaseErnestPlayer; });
}

if (typeof window !== 'undefined') {
  window.PeaseErnestPlayer = peaseErnestPlayer;
}

export default peaseErnestPlayer;