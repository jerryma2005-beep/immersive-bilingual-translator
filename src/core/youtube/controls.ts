import type { PublicSettings } from '@/src/types';
import type { SubtitleExportFormat, YoutubeSubtitleSnapshot } from '@/src/types/youtube';
import { createControlsDom } from './controls-dom';
import {
  canDownloadSelection,
  selectionFromChoice,
  type SubtitleExportChoice,
  type SubtitleExportSelection,
} from './export-choices';
import { describeYoutubeStatus } from './status';

export interface YouTubeControlActions {
  toggleEnabled(next: boolean): void;
  selectTrack(trackId: string): void;
  download(selection: SubtitleExportSelection): void;
  retry(): void;
}

/**
 * 右下角原生风格控制按钮 + 下载/轨道菜单（Shadow DOM，纯 DOM 实现）。
 * 控制器只负责 mount/update/unmount，菜单开关与导出选项在本地维护。
 */
export class YouTubeControls {
  private readonly dom = createControlsDom();
  private readonly host = this.dom.host;
  private open = false;
  private trackSignature = '';
  private contentTouched = false;
  private lastSnapshot: YoutubeSubtitleSnapshot | null = null;
  private guardedPlayer: HTMLElement | null = null;
  private readonly guardObserver = new MutationObserver(() => this.keepControlsAwake());

  constructor(private readonly actions: YouTubeControlActions) {
    const { button, shadow } = this.dom;
    shadow.addEventListener('keydown', (event) => {
      if (event instanceof KeyboardEvent && event.key === 'Escape' && this.open) {
        this.setOpen(false);
        button.focus();
      }
    });
    button.addEventListener('click', () => this.setOpen(!this.open));
    this.dom.toggle.addEventListener('click', () => {
      this.actions.toggleEnabled(!(this.lastSnapshot?.enabled ?? false));
    });
    this.dom.retry.addEventListener('click', () => this.actions.retry());
    this.dom.trackSelect.addEventListener('change', () => {
      if (this.dom.trackSelect.value) this.actions.selectTrack(this.dom.trackSelect.value);
    });
    this.dom.formatSelect.addEventListener('change', () => this.refreshDownloadState());
    this.dom.contentSelect.addEventListener('change', () => {
      this.contentTouched = true;
      this.refreshDownloadState();
    });
    this.dom.timestamps.addEventListener('change', () => this.refreshDownloadState());
    this.dom.download.addEventListener('click', () => {
      if (this.dom.download.disabled) return;
      this.actions.download(this.readSelection());
    });
    document.addEventListener('pointerdown', this.onDocumentPointerDown, true);
  }

  mount(player: HTMLElement): boolean {
    const controls = player.querySelector<HTMLElement>('.ytp-right-controls');
    if (!controls) return false;
    if (this.host.parentElement !== controls) controls.appendChild(this.host);
    return true;
  }

  unmount(): void {
    this.setOpen(false);
    this.host.remove();
  }

  dispose(): void {
    this.unmount();
    document.removeEventListener('pointerdown', this.onDocumentPointerDown, true);
  }

  setOpen(next: boolean): void {
    this.open = next;
    this.dom.menu.hidden = !next;
    this.dom.button.setAttribute('aria-expanded', String(next));
    this.guardNativeControls();
  }

  /**
   * 菜单在原生控制栏内；打开时阻止 YouTube 的 ytp-autohide 把菜单一起隐藏。
   * 只移除自动隐藏 class，不注入宿主全局样式；关闭菜单后恢复由 YouTube 自行管理。
   */
  private guardNativeControls(): void {
    this.guardObserver.disconnect();
    if (!this.open) {
      this.guardedPlayer = null;
      return;
    }
    const player = this.host.closest<HTMLElement>('.html5-video-player');
    if (!player) return;
    this.guardedPlayer = player;
    this.keepControlsAwake();
    this.guardObserver.observe(player, { attributes: true, attributeFilter: ['class'] });
  }

  private keepControlsAwake(): void {
    if (!this.open || !this.guardedPlayer) return;
    // 仅在 class 确实存在时写入，避免 MutationObserver 因同值属性写入而自我触发。
    if (this.guardedPlayer.classList.contains('ytp-autohide')) {
      this.guardedPlayer.classList.remove('ytp-autohide');
    }
    if (this.guardedPlayer.classList.contains('ytp-autohide-active')) {
      this.guardedPlayer.classList.remove('ytp-autohide-active');
    }
  }

  update(snapshot: YoutubeSubtitleSnapshot, settings: PublicSettings | null): void {
    this.lastSnapshot = snapshot;
    const { button, toggle, status, trackSelect, retry, contentSelect } = this.dom;
    button.setAttribute('aria-pressed', String(snapshot.enabled));
    button.setAttribute('title', snapshot.enabled ? '沉浸式双语字幕：已开启' : '沉浸式双语字幕：已关闭');
    toggle.setAttribute('aria-checked', String(snapshot.enabled));
    status.textContent = describeYoutubeStatus(snapshot);
    status.classList.toggle('error', snapshot.status === 'error');
    const signature = snapshot.tracks
      .map((track) => `${track.id}|${track.name}|${track.kind}`)
      .join('\n');
    if (signature !== this.trackSignature) {
      this.trackSignature = signature;
      trackSelect.replaceChildren();
      if (snapshot.tracks.length === 0) {
        trackSelect.add(new Option('暂无可用字幕轨道', ''));
      } else {
        for (const track of snapshot.tracks) {
          const kind = track.kind === 'asr' ? '自动生成' : '人工';
          trackSelect.add(new Option(`${track.name} · ${kind}`, track.id));
        }
      }
    }
    trackSelect.disabled = snapshot.tracks.length === 0;
    if (
      snapshot.selectedTrackId &&
      snapshot.tracks.some((track) => track.id === snapshot.selectedTrackId)
    ) {
      trackSelect.value = snapshot.selectedTrackId;
    }
    if (!this.contentTouched && settings) {
      contentSelect.value =
        settings.youtube.subtitleOrder === 'translation-first'
          ? 'bilingual-translation'
          : 'bilingual-original';
    }
    retry.hidden = !(snapshot.status === 'error' && snapshot.tracks.length > 0);
    this.refreshDownloadState();
  }

  private refreshDownloadState(): void {
    const format = this.dom.formatSelect.value as SubtitleExportFormat;
    const choice = this.dom.contentSelect.value as SubtitleExportChoice;
    this.dom.timestamps.disabled = format !== 'txt';
    const snapshot = this.lastSnapshot;
    const hasCues = Boolean(snapshot && snapshot.cues.length > 0);
    const canDownload = canDownloadSelection(snapshot, choice);
    this.dom.download.disabled = !canDownload;
    if (!hasCues) {
      this.dom.hint.textContent =
        snapshot?.status === 'loading' ? '正在加载字幕，完成后可下载。' : '字幕加载完成后可下载。';
    } else if (!canDownload && choice !== 'original') {
      this.dom.hint.textContent = '字幕翻译完成后可下载译文或双语文件。';
    } else {
      this.dom.hint.textContent = '';
    }
  }

  private readSelection(): SubtitleExportSelection {
    const format = this.dom.formatSelect.value as SubtitleExportFormat;
    const choice = this.dom.contentSelect.value as SubtitleExportChoice;
    return selectionFromChoice(choice, format, this.dom.timestamps.checked);
  }

  private readonly onDocumentPointerDown = (event: PointerEvent): void => {
    if (!this.open) return;
    if (!event.composedPath().includes(this.host)) this.setOpen(false);
  };
}
