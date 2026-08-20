# Alarm Clock

A polished, responsive single-page alarm clock built with HTML5, CSS3, and Vanilla JavaScript.

Designed and developed by [Mubin Rathod](https://github.com/rathodmubin10-svg).

## Features

- Real-time digital clock and date using local system time
- 12-hour and 24-hour clock formats
- Alarm scheduling with hour, minute, and AM/PM selection
- Local MP3 ringtone with continuous looping playback
- Stop alarm and 5-minute snooze controls
- Alarm volume control and ringtone test button
- Web Audio fallback when the ringtone file is unavailable
- Saved alarm, volume, and display preference with Local Storage
- Optional browser notifications
- Responsive layout and keyboard-accessible controls

## Technologies

- HTML5
- CSS3
- Vanilla JavaScript
- HTML5 Audio and Web Audio API
- Local Storage

## Getting Started

1. Clone this repository:

   ```bash
   git clone https://github.com/rathodmubin10-svg/alarm-clock.git
   ```

2. Open the project folder.

3. Add your preferred alarm sound as:

   ```
   audio/alarm-ringtone.mp3
   ```

4. Open `index.html` in a modern browser.

For the smoothest local-development experience, use a local server such as VS Code's Live Server extension.

## Using the Alarm

1. Choose 12-hour or 24-hour display mode.
2. Select an alarm time and click **Set alarm**.
3. Click **Enable alarm sound** to let the browser unlock audio playback.
4. Use **Test alarm sound** to confirm that the ringtone works.
5. When the alarm rings, select **Stop alarm** or **Snooze 5 min**.

## Ringtone Setup

The primary ringtone is intentionally loaded locally from:

`audio/alarm-ringtone.mp3`

No online ringtone is downloaded or bundled. Add an MP3 file you have permission to use at that path. If the file is absent or cannot load, the app displays a warning and uses a repeating Web Audio fallback where supported.

## Browser Audio Notes

Browsers cannot override device volume, browser tab muting, silent mode, Do Not Disturb, or autoplay policies. For reliable sound playback:

- Keep the browser tab open and unmuted.
- Click **Enable alarm sound** after opening the app.
- Set your device and browser volume appropriately.

## Project Structure

```
.
├── index.html
├── style.css
├── script.js
├── audio/
│   └── alarm-ringtone.mp3   # Add your own permitted ringtone file
└── README.md
```

## Author

**Mubin Rathod**

- GitHub: [rathodmubin10-svg](https://github.com/rathodmubin10-svg)
- LinkedIn: [mubin-rathod-86ab75368](https://www.linkedin.com/in/mubin-rathod-86ab75368/)
- Email: [rathodmubin10@gmail.com](mailto:rathodmubin10@gmail.com)
