# 1.1.6

<!-- highlights
- Fixed zoom and companion tracks drifting after timeline cuts or speed changes
- Preserved natural voice pitch when exporting sped-up clips
- Fixed 3D tilt frame crop and preview annotation selection alignment
-->

- Fixed zoom segments on the timeline drifting out of sync with the actual preview and exported video after trimming, splitting, deleting segments, or changing playback speed.
- Camera, microphone, system audio, cursor, keyboard, annotation, and caption tracks (including word-level timing and cloud transcription) now stay aligned when you cut or change the speed of a recording.
- Fixed zoom scale sliders, preview drag positioning, and switching from Auto to Manual zoom not taking effect or reverting on reload.
- Sped-up and slowed-down clips now preserve natural audio pitch during MP4 export instead of sounding chipmunked or deepened, and split boundaries no longer double-trigger click sounds.
- Fixed the 3D spatial tilt effect showing uncropped margins when frame crop is active, and aligned annotation selection handles and hit-testing on the preview canvas when stage padding or zoom is applied.

# 1.1.5

<!-- highlights
- More reliable MP4 and GIF export saving
- Better export failure diagnostics and sleep-safe hang detection
-->

- Exported MP4 and GIF files now retry briefly when antivirus software, Windows Search, or a sync app temporarily locks the destination file, preventing finished exports from failing at the last step.
- Added more specific export failure diagnostics (sent only if you allow anonymous usage data) so any remaining export issues can be pinpointed faster.
- Fixed the UI hang watchdog counting system sleep and Modern Standby time as a UI freeze when waking from idle.

# 1.1.4

<!-- highlights
- Faster startup and smoother Windows UI
- More reliable global shortcuts, auto-launch, and shutdown handling
-->

- Updated the desktop UI engine for faster startup, smoother editor preview scrubbing, and improved layout responsiveness.
- Moved global shortcuts, Launch at Windows login (MSIX StartupTask), and Windows shutdown/update exit handling onto the native desktop host layer for better reliability.
- Fixed a background project-save concurrency issue and removed a duplicate device scan during startup.
- Fixed a false-positive UI hang report that could fire during slow cold startups.

# 1.1.3

<!-- highlights
- Clean exit on Windows shutdown and Store updates
- Opt-in crash, hang, and usage diagnostics restored
-->

- Fixed ScreenCam staying open or triggering Windows hang reports when quitting from the system tray while secondary windows are open, or when Windows shuts down, logs off, or applies a Microsoft Store update.
- Fixed a background backdrop thread termination crash on exit.
- Restored opt-in anonymous usage analytics and unclean-exit / UI-hang diagnostics (only active when you allow anonymous usage data in Settings or onboarding).

# 1.0.31

<!-- highlights
- Better recording failure diagnostics
-->

- Recording startup failures now keep the underlying Windows capture error code instead of a generic device error, making GPU and capture-setup issues easier to identify.
- Video encoding failures now record the failing Media Foundation write step along with the selected encoder details and recording dimensions (sent only if you allow usage data), so encoding issues can be diagnosed faster.

# 1.0.30

<!-- highlights
- New Simple Recording mode for instant MP4 videos
- Unified three-mode toolbar switcher
-->

- Added Simple Recording alongside Studio Recording: record your screen with system audio straight to a ready-to-share MP4 file without creating a project.
- Replaced the separate mode toggle with a unified three-mode switcher (Screenshot, Simple Recording, Studio Recording) on the capture toolbar.
- Finished simple recordings appear in a quick-action card where you can copy, save, preview inline with playback scrubbing, reveal in File Explorer, move to the Recycle Bin, or open in the editor whenever you want to refine the clip.
- Added an independent Simple Recordings section in Settings > Recording to choose an automatic cleanup period or clear saved simple recordings manually.

# 1.0.29

<!-- highlights
- Recordings are much less likely to be lost when saving fails
- Smoother recording frame rate
-->

- Fixed recordings sometimes failing to save with an "access denied" error after you stop, which happened when antivirus software, Windows Search or a sync app briefly opened the new files. ScreenCam now waits for those files to be released instead of giving up.
- If saving a recording still fails, ScreenCam now keeps the recording safe and the error window offers Retry save, Save to another folder and Show raw video, so the recording is no longer lost.
- Fixed very small area and window recordings (less than about 160 pixels wide or 128 pixels tall) failing to save on some graphics cards.
- When a recording can't be saved, the error message now only suggests checking disk space if the disk is actually full.
- Smoother, more stable recording frame rate, especially on high refresh rate (120 Hz and above) displays and while a game or other app keeps the GPU busy.

# 1.0.28

<!-- highlights
- Click zoom now matches the macOS app
-->

- Fixed every single click being recorded as a double click, which made the automatic click zoom closer than intended (2.18x instead of 2x). New recordings now zoom in the same amount as on macOS.
- New full-screen recordings now start without a background, padding, rounded corners or shadow, as on macOS. Window and area recordings still start with the wallpaper background.
- New window recordings now match the window's own rounded corners (square when the window is maximized) instead of always using a larger fixed radius.

# 1.0.27

<!-- highlights
- Better problem diagnostics
-->

- ScreenCam now records more detailed diagnostics when saving a recording fails, a recording is slow to start, an editor action fails or the app quits unexpectedly (sent only if you allow usage data), so we can find and fix problems faster.

# 1.0.26

<!-- highlights
- Recording speed edits now work correctly
- More reliable recording and purchase recovery
-->

- Fixed recording clip speed changes snapping back to 1x. The total duration now updates after edits, and saved projects keep the selected clip speed.
- If saving or opening a recording gets stuck after you stop, ScreenCam now shows an error instead of staying on "Processing Recording" indefinitely. If the recording was saved, the message explains how to reopen it.
- Improved Restore Purchases to help recognize redeemed Pro access before the PC's local license finishes syncing.
- Fixed the recording toolbar turning black after Windows restarts the desktop compositor.

# 1.0.25

<!-- highlights
- More reliable recording start and save
-->

- If a recording does not start within 30 seconds, ScreenCam now stops trying and tells you, and you can cancel while it is starting. A recording that gets stuck saving now ends with an error after 5 minutes instead of waiting forever.
- When the camera, a microphone or system audio fails as a recording stops, the rest of the recording is kept. If the encoder fails partway through, ScreenCam tries to save what was already recorded.
- Closing ScreenCam during a recording now gives it more time to finish saving.
- ScreenCam now closes properly when Windows installs an update, and reopens afterward.
- The crop and caption windows close by themselves if they crash, so the editor no longer stays blocked. The preview also tries to recover after a graphics driver reset.
- You can close the unlock window if Microsoft Store does not respond.

# 1.0.24

<!-- highlights
- More reliable recording start
-->

- Fixed an occasional problem where a recording could stay on "Starting...": the Stop and Cancel buttons stayed unavailable while the screen was already being recorded, and system audio came out silent.

# 1.0.23

<!-- highlights
- Smoother capsule shapes
-->

- Capsule buttons and toolbars now ease their curves into the straight edges, like iOS 26.

# 1.0.22

<!-- highlights
- More reliable camera start
-->

- When the camera fails to open at the start of a recording, ScreenCam now waits briefly and tries again once. If it still cannot open, it explains that the camera may be in use by another app or unavailable.
- A denied camera permission is now reported as a permission problem.
- Improved diagnostics for recording start/stop failures and moments when the app stops responding, to help us find and fix issues faster.

# 1.0.21

<!-- highlights
- Finish long recordings faster
-->

- Stopping a recording is much faster, especially for long recordings: audio is encoded while you record, and saving avoids copying video files when possible.

# 1.0.20

<!-- highlights
- Refreshed recording toolbar material
- Clearer editor header
-->

- Updated the recording toolbar to use Windows system Acrylic material, with a solid-color fallback when unavailable.
- Gave the light-theme editor header a subtle gray background to better separate it from the content.

# 1.0.19

<!-- highlights
- Faster screen recording startup
- Fixed editor foreground activation from the tray and preview card
-->

- Prepare recording resources earlier and prepare screen capture and audio during the start sound, reducing the wait for first and repeated screen recordings.
- Removed unnecessary performance sampling from recording startup while keeping the full start sound.
- Fixed the editor staying behind other apps when restoring ScreenCam from the tray or clicking Edit on a preview card.

# 1.0.18

<!-- highlights
- More complete window recordings and clearer click effects
- Audio device selection and recording quality controls
- Area recording shade and smoother editor opening
-->

- Window recordings now include supported pop-up menus. Fixed menus being cut off when overlapped by the recording toolbar.
- Choose and remember the system audio output and microphone used for recording.
- Distinguish right-click effects from left clicks, with a centre mark for middle and side buttons.
- Added recording quality options, area aspect ratios and exact size inputs, plus shading outside the selected area while recording.
- Reduced cursor stalls after recording and repeated recording startup work.
- Fixed white flashes when opening the editor and the video disappearing before the editor closes.
- Improved editor startup failure messages and recovery, and handled late Microsoft Store timeout errors.
- Opening a project now starts in the Drafts folder. Recording toolbar wording, shortcuts and camera mirror settings are clearer.
- Splitting a screen recording now also splits the camera track at the same point, keeping your screen, camera and recorded audio edits together.

# 1.0.17

<!-- highlights
- Clearer versions and release notes for updates
-->

- Update notices show the matching Microsoft Store catalog version when available, with a link to the full release notes between your installed version and that version.
- Missing version information or release notes are clearly indicated, while available Store updates remain accessible.

# 1.0.16

<!-- highlights
- Fixed missed Microsoft Store updates
-->

- Fixed Check for Updates incorrectly reporting that ScreenCam is up to date when Microsoft Store has an update available.
- Update reminders are checked again after restarting, preventing outdated prompts and keeping later updates visible.

# 1.0.15

<!-- highlights
- Click the tray icon to restore your editor
-->

- Clicking the system tray icon now brings the open editor or its dialog to the front, restoring the editor if it is minimized.

# 1.0.14

<!-- highlights
- Smoother cursor motion and blur
- Fixed toolbar white blocks after waking
- More reliable updates and restarting
-->

- Smoother cursor motion blur, with more consistent cursor sampling in new recordings.
- Fixed white blocks in the recording toolbar and improved its recovery after sleep or display changes.
- Update prompts stay visible beside the toolbar and no longer offer the version already installed.
- Improved exit and restart reliability.
- Fixed missing tooltip text on the system tray icon.

# 1.0.13

<!-- highlights
- Fixes a crash at launch in many regions
-->

- Fixed ScreenCam closing right after it starts when Windows uses a regional format with a decimal comma, such as German, French, Russian, Polish, Slovenian or Brazilian Portuguese.
- Crash reports are now saved and offered reliably whatever the regional format or calendar.

# 1.0.12

<!-- highlights
- Store update reminders with what's new
- Screenshots select like recordings
- Faster editing in long recordings
-->

- Get notified of Microsoft Store updates and see what's new.
- Screenshot selection now works like recording selection.
- Redesigned screenshot quick actions card with a faster menu.
- Faster editing in long recordings.
- Export dialogs stay centred, and the editor opens at a better size.
- Interface text follows the app language, and Chinese text is no longer too bold.

# 1.0.11

<!-- highlights
- Word-by-word captions, offline or cloud
- New Screenshots settings and shutter sound
- Send feedback from inside the app
-->

- Generate word-by-word captions for your recordings, either fully offline on your PC with a local Whisper model (downloaded on first use) or through a cloud transcription provider with your own API key.
- Edit captions on the new caption lane, in the Captions inspector, or in the Edit Captions window; select a caption to play it back, see its waveform, and adjust the timing of individual words.
- Caption styles, including blur and glass backgrounds, appear in the preview and in exports, and presets now save the caption look.
- A new Screenshots settings page lets you choose the shutter sound, the quick actions card, deleting or closing after copy, and a separate cleanup period for temporary screenshots.
- Full-display screenshots play a shutter sound and briefly flash the screen, and a new "Open Screenshot Toolbar" shortcut and tray menu item are available.
- Screenshots now behave like the macOS app: area screenshots are taken as soon as you release the mouse, display screenshots capture the display under the pointer, and files are named like "Screenshot 2026-10-23 14.30.00.png".
- Screenshot shortcuts are no longer assigned by default; shortcuts already saved in your settings are kept.
- Send feedback to the developers from inside the app.
- The welcome tour ends by asking whether to share anonymous usage analytics.
- HDR recordings keep the color of bright highlights when converted to SDR.
- Preview audio keeps playing through sped-up clips.
- Projects created on macOS keep their captions and keyboard data when saved on Windows.

# 1.0.10

<!-- highlights
- Screenshots now available to everyone
- Double-click a selection to capture
- Faster screenshots, including on HDR
-->

- Screenshots are now available to everyone instead of being an experimental setting, with entries in the recording toolbar and the tray menu.
- Double-click inside a selected area to take the screenshot.
- The area outside the selection is shaded while you select on a frozen screen.
- Screenshots start faster, including on HDR displays.
- Screenshot cards show sharper text and thumbnails, and the quick actions menu and Show in Explorer work more reliably.
- The screenshot editor can be dragged by its title bar again.
- Selection handles look and behave the same when selecting an area for screenshots, recordings, and Crop.

# 1.0.9

<!-- highlights
- New first-run welcome tour
- Sharper toolbar icons at 150% scaling
- Cleaner Settings window
-->

- A first-run welcome tour introduces recording and editing, as in the macOS app.
- Recording toolbar icons are sharper at 150% display scaling, and Chinese window titles and labels in the selection bar are easier to read.
- The Settings window no longer shows a redundant Close button.

# 1.0.8

<!-- highlights
- Redesigned recording toolbar with pause
- GIF export and copy to clipboard
- Faster background exports with HEVC
-->

- Redesigned recording toolbar matching the macOS app, with acrylic capsule cards, live audio meters, smooth transitions, and buttons to mute the camera, microphone, system audio, and keyboard overlay while recording.
- Pause and resume recordings from the toolbar or the tray menu, which now shows the current recording state.
- A compact selection bar for Display, Window, and Area capture; press Enter to start recording, and window capture shows the app icon and window title.
- Cameras are recorded natively, including OBS Virtual Camera, and ScreenCam only records the camera you selected, warning you while recording if it sends no video.
- Windows screen capture permission is settled before recording starts, and capture permissions can be managed in Settings.
- HDR app windows are tone-mapped correctly on HDR displays, and capture runs smoothly at up to 60 fps with less overhead.
- Recordings end cleanly when the captured window closes or an audio device is disconnected.
- Exports run in the background with a progress indicator that you can cancel at any time.
- Export to GIF or copy the result to the clipboard from the export dialog and quick export.
- Faster exports in a single encoding pass; the Automatic codec uses H.265/HEVC, a default codec can be set in Settings > Export, and MP4 files start playing sooner when streamed.
- The export dialog starts from the macOS defaults and shows a steadier remaining-time estimate, a clear canceled state, and readable default file names.
- Export, Crop, and preset confirmation dialogs open in their own windows above the editor.
- A File menu with Open Recent, Rename, Save, and Save As, plus recent projects in the taskbar jump list.
- Add your own wallpaper images in Settings.
- Open ScreenCam at login, and a new About page in Settings.
- Timeline improvements, including a zoom clip context menu, an easier-to-find Split action, Ctrl+Y to redo, and single-step undo for more edits.
- Keyboard overlays label Windows modifier keys with words and no longer show phantom or duplicate key presses.
- Simplified Chinese now covers the editor, toolbar, export, and quick actions throughout.
- Deleted drafts are moved to the Recycle Bin, and a saved crash report is offered on the next launch.
- A redesigned ScreenCam Pro window, with support for monthly subscribers and 60-, 90-, and 180-day codes, and the remaining Pro period shown in Settings.
- Background music stays in sync in exports, and audio in sped-up clips is time-stretched.
- The editor opens faster, plays back more smoothly, and frees memory after it is closed.

# 1.0.7

<!-- highlights
- Mesh gradient backgrounds with noise texture
- Refreshed sliders and segmented controls
- Fixed startup without Visual C++ runtime
-->

- Mesh gradient backgrounds, plus an optional noise texture with adjustable density, intensity, and size.
- Refreshed sliders and segmented controls matching the macOS app.
- Support for 365-day ScreenCam Pro codes.
- Fixed ScreenCam failing to start on PCs without the Visual C++ runtime installed.

# 1.0.5

<!-- highlights
- Smaller download, about 120 MB installed
-->

- Smaller download: the installed app shrinks from about 214 MB to about 120 MB.

# 1.0.4

<!-- highlights
- First release on the Microsoft Store
- Record a display, window or area
- Zooms, cursor styles and MP4 export
-->

- First release of ScreenCam for Windows on the Microsoft Store.
- Record a display, a window, or an area, with camera, microphone, and system audio.
- Edit recordings with zooms and 3D spatial zoom, cursor styles and click sounds, keyboard overlays, annotations, backgrounds and wallpapers, device mockups, background music, crop, speed changes, and presets.
- A quick actions card after each recording, and customizable global recording shortcuts.
- Export edited recordings to MP4.
- ScreenCam Pro unlocks export, as a one-time purchase, a monthly subscription, or a 30-day code.
- Screenshots are available as an experimental feature in Settings.
