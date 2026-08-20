(() => {
	'use strict';

	const $ = (selector) => document.querySelector(selector);
	const els = {
		time: $('#currentTime'),
		date: $('#currentDate'),
		card: $('#alarmCard'),
		form: $('#alarmForm'),
		hour: $('#alarmHour'),
		minute: $('#alarmMinute'),
		period: $('#alarmPeriod'),
		time24: $('#alarmTime24'),
		fields12: $('#twelveHourFields'),
		fields24: $('#twentyFourHourFields'),
		formatButtons: document.querySelectorAll('.format-button'),
		error: $('#formError'),
		status: $('#alarmStatus'),
		cancel: $('#cancelButton'),
		ringing: $('#ringingControls'),
		stop: $('#stopButton'),
		snooze: $('#snoozeButton'),
		audioNotice: $('#audioNotice'),
		ringingBadge: $('#ringingBadge'),
		enableSound: $('#enableSoundButton'),
		testSound: $('#testSoundButton'),
		volume: $('#alarmVolume'),
		volumeValue: $('#volumeValue'),
		soundWarning: $('#soundWarning'),
		soundState: $('#soundState')
	};
	let format = safeGet('clockFormat') || '12';
	let alarm = readAlarm();
	let alarmRinging = false;
	let alarmAudio = null; // One reusable local ringtone element, never recreated for an alarm.
	let ringtoneAvailable = null;
	let audioContext = null; // Only used when the local MP3 cannot load.
	let fallbackTimer = null;
	let activeOscillators = [];
	let testTimer = null;
	let alarmVolume = Math.max(0, Math.min(100, Number(safeGet('alarmVolume') || 100)));

	function safeGet(key) {
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	}

	function safeSet(key, value) {
		try {
			localStorage.setItem(key, value);
		} catch {
			/* Storage is optional. */ }
	}

	function safeRemove(key) {
		try {
			localStorage.removeItem(key);
		} catch {
			/* Storage is optional. */ }
	}

	function readAlarm() {
		try {
			const saved = JSON.parse(safeGet('alarmClockAlarm'));
			return saved && Number.isInteger(saved.hour) && Number.isInteger(saved.minute) ? saved : null;
		} catch {
			return null;
		}
	}

	function saveAlarm() {
		if (alarm) safeSet('alarmClockAlarm', JSON.stringify(alarm));
		else safeRemove('alarmClockAlarm');
	}

	function showError(message) {
		els.error.textContent = message;
		els.error.hidden = !message;
	}

	function showSoundWarning(message) {
		els.soundWarning.textContent = message;
		els.soundWarning.hidden = !message;
	}

	function setSoundState(enabled) {
		els.soundState.textContent = enabled ? 'Sound enabled' : 'Not enabled';
		els.soundState.classList.toggle('is-enabled', enabled);
	}

	function populateSelects() {
		for (let i = 1; i <= 12; i++) els.hour.add(new Option(String(i).padStart(2, '0'), i));
		for (let i = 0; i < 60; i++) els.minute.add(new Option(String(i).padStart(2, '0'), i));
	}
	// Uses local system time and runs every second so time/date update naturally at midnight.
	function updateClock() {
		const now = new Date();
		els.time.textContent = new Intl.DateTimeFormat(undefined, {
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hour12: format === '12'
		}).format(now);
		els.date.textContent = new Intl.DateTimeFormat(undefined, {
			weekday: 'long',
			month: 'long',
			day: 'numeric',
			year: 'numeric'
		}).format(now);
		checkAlarm(now);
	}

	function displayAlarm(hour = alarm?.hour, minute = alarm?.minute) {
		if (!Number.isInteger(hour)) return '';
		if (format === '24') return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
		return `${String(hour % 12 || 12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
	}

	function setStatus(kind, title, detail) {
		const icon = {
			idle: '○',
			set: '✓',
			ringing: '!',
			stopped: '✓'
		} [kind];
		els.status.className = `alarm-status status-${kind}`;
		els.status.innerHTML = `<span class="status-icon" aria-hidden="true">${icon}</span><div><strong>${title}</strong><span>${detail}</span></div>`;
	}

	function updateFormat(next) {
		format = next;
		safeSet('clockFormat', format);
		els.fields12.classList.toggle('hidden', format !== '12');
		els.fields24.classList.toggle('hidden', format !== '24');
		els.formatButtons.forEach((button) => {
			const selected = button.dataset.format === format;
			button.classList.toggle('is-active', selected);
			button.setAttribute('aria-pressed', selected);
		});
		updateClock();
		if (alarm && !alarmRinging) setStatus('set', `Alarm set for ${displayAlarm()}`, 'Your alarm will ring at the next occurrence.');
	}

	function getSelectedTime() {
		if (format === '24') {
			if (!els.time24.value) return null;
			const [hour, minute] = els.time24.value.split(':').map(Number);
			return {
				hour,
				minute
			};
		}
		if (!els.hour.value || !els.minute.value) return null;
		let hour = Number(els.hour.value);
		if (els.period.value === 'PM' && hour !== 12) hour += 12;
		if (els.period.value === 'AM' && hour === 12) hour = 0;
		return {
			hour,
			minute: Number(els.minute.value)
		};
	}
	// Saves a new occurrence and clears the trigger guard, then unlocks audio via this user action.
	function setAlarm(event) {
		event.preventDefault();
		showError('');
		const selected = getSelectedTime();
		if (!selected || selected.hour > 23 || selected.minute > 59) {
			showError('Please select a valid alarm time.');
			return;
		}
		stopAlarmSound();
		alarmRinging = false;
		els.ringing.hidden = true;
		els.ringingBadge.hidden = true;
		els.card.classList.remove('alarm-ringing');
		alarm = {
			...selected,
			triggeredKey: null
		};
		saveAlarm();
		initializeAudio();
		setStatus('set', `Alarm set for ${displayAlarm()}`, 'Your alarm will ring at the next occurrence.');
		els.cancel.disabled = false;
	}
	// The calendar key marks the occurrence before starting it, so play() cannot repeat every second.
	function checkAlarm(now) {
		if (!alarm || alarmRinging || now.getHours() !== alarm.hour || now.getMinutes() !== alarm.minute) return;
		const key = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
		if (alarm.triggeredKey === key) return;
		alarm.triggeredKey = key;
		saveAlarm();
		triggerAlarm();
	}

	function triggerAlarm() {
		alarmRinging = true;
		els.card.classList.add('alarm-ringing');
		els.ringing.hidden = false;
		els.ringingBadge.hidden = false;
		setStatus('ringing', 'Alarm is ringing!', 'Wake up! Your alarm is ringing.');
		startAlarmSound();
		if ('Notification' in window && Notification.permission === 'granted') new Notification('Alarm Clock', {
			body: 'Your alarm is ringing!'
		});
	}

	// The MP3 is always the primary ringtone. Missing media is reported and activates the fallback path.
	function initializeAudio() {
		if (alarmAudio) return;
		alarmAudio = new Audio('audio/alarm-ringtone.mp3');
		alarmAudio.loop = true;
		alarmAudio.volume = alarmVolume / 100;
		alarmAudio.preload = 'auto';
		alarmAudio.addEventListener('canplaythrough', () => {
			ringtoneAvailable = true;
			showSoundWarning('');
		});
		alarmAudio.addEventListener('error', () => {
			ringtoneAvailable = false;
			showSoundWarning('Alarm ringtone is unavailable. Add alarm-ringtone.mp3 to the audio folder.');
			if (alarmRinging) startAlarmSound();
		});
		alarmAudio.load();
	}

	function initializeFallbackAudio() {
		try {
			const Ctor = window.AudioContext || window.webkitAudioContext;
			if (!Ctor) return false;
			if (!audioContext) audioContext = new Ctor();
			if (audioContext.state === 'suspended') audioContext.resume();
			return true;
		} catch {
			return false;
		}
	}

	function fallbackTone() {
		if (!audioContext || audioContext.state !== 'running') return;
		const oscillator = audioContext.createOscillator(),
			gain = audioContext.createGain(),
			now = audioContext.currentTime;
		oscillator.type = 'square';
		oscillator.frequency.setValueAtTime(880, now);
		oscillator.frequency.setValueAtTime(660, now + .18);
		gain.gain.setValueAtTime(.0001, now);
		gain.gain.exponentialRampToValueAtTime(.16, now + .015);
		gain.gain.exponentialRampToValueAtTime(.0001, now + .38);
		oscillator.connect(gain).connect(audioContext.destination);
		oscillator.start(now);
		oscillator.stop(now + .4);
		activeOscillators.push(oscillator);
		oscillator.onended = () => {
			activeOscillators = activeOscillators.filter((node) => node !== oscillator);
		};
	}
	// MP3 playback loops until stopped. The repeating Web Audio tone runs only for a missing ringtone file.
	async function startAlarmSound() {
		initializeAudio();
		if (alarmAudio && ringtoneAvailable !== false) {
			try {
				alarmAudio.pause();
				alarmAudio.currentTime = 0;
				alarmAudio.volume = alarmVolume / 100;
				await alarmAudio.play();
				els.audioNotice.hidden = true;
				return;
			} catch {
				els.audioNotice.textContent = 'Please enable alarm sound by interacting with the page.';
				els.audioNotice.hidden = false;
				return;
			}
		}
		if (!initializeFallbackAudio()) {
			els.audioNotice.textContent = 'Please enable alarm sound by interacting with the page.';
			els.audioNotice.hidden = false;
			return;
		}
		fallbackTone();
		fallbackTimer = window.setInterval(fallbackTone, 750);
	}
	// Stops HTML audio, fallback oscillators, tests, and all related timers immediately.
	function stopAlarmSound() {
		if (testTimer) clearTimeout(testTimer);
		testTimer = null;
		if (alarmAudio) {
			alarmAudio.pause();
			alarmAudio.currentTime = 0;
		}
		if (fallbackTimer) clearInterval(fallbackTimer);
		fallbackTimer = null;
		activeOscillators.forEach((node) => {
			try {
				node.stop();
			} catch {}
		});
		activeOscillators = [];
	}

	function stopAlarm() {
		stopAlarmSound();
		alarmRinging = false;
		els.card.classList.remove('alarm-ringing');
		els.ringing.hidden = true;
		els.ringingBadge.hidden = true;
		if (alarm) setStatus('stopped', 'Alarm stopped.', `Your alarm remains set for ${displayAlarm()}.`);
	}
	// Snooze stops all sounds and creates a new local five-minute alarm occurrence.
	function snoozeAlarm() {
		const then = new Date(Date.now() + 300000);
		stopAlarmSound();
		alarmRinging = false;
		els.card.classList.remove('alarm-ringing');
		els.ringing.hidden = true;
		els.ringingBadge.hidden = true;
		alarm = {
			hour: then.getHours(),
			minute: then.getMinutes(),
			triggeredKey: null
		};
		saveAlarm();
		setStatus('set', `Snoozed until ${displayAlarm()}`, 'Your alarm will ring again in five minutes.');
	}

	function cancelAlarm() {
		stopAlarmSound();
		alarmRinging = false;
		alarm = null;
		saveAlarm();
		els.card.classList.remove('alarm-ringing');
		els.ringing.hidden = true;
		els.ringingBadge.hidden = true;
		els.cancel.disabled = true;
		setStatus('idle', 'No alarm set', 'Choose a time above to get started.');
		showError('');
	}
	async function enableSound() {
		initializeAudio();
		if (!alarmAudio || ringtoneAvailable === false) {
			showSoundWarning('Alarm ringtone is unavailable. Add alarm-ringtone.mp3 to the audio folder.');
			return;
		}
		try {
			alarmAudio.volume = alarmVolume / 100;
			await alarmAudio.play();
			alarmAudio.pause();
			alarmAudio.currentTime = 0;
			setSoundState(true);
			showSoundWarning('');
			if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
		} catch {
			els.audioNotice.textContent = 'Please enable alarm sound by interacting with the page.';
			els.audioNotice.hidden = false;
		}
	}
	async function testAlarmSound() {
		initializeAudio();
		if (!alarmAudio || ringtoneAvailable === false) {
			showSoundWarning('Alarm ringtone is unavailable. Add alarm-ringtone.mp3 to the audio folder.');
			return;
		}
		stopAlarmSound();
		try {
			alarmAudio.volume = alarmVolume / 100;
			await alarmAudio.play();
			setSoundState(true);
			testTimer = window.setTimeout(stopAlarmSound, 4000);
		} catch {
			els.audioNotice.textContent = 'Please enable alarm sound by interacting with the page.';
			els.audioNotice.hidden = false;
		}
	}

	function updateVolume() {
		alarmVolume = Number(els.volume.value);
		els.volumeValue.value = `${alarmVolume}%`;
		els.volumeValue.textContent = `${alarmVolume}%`;
		safeSet('alarmVolume', alarmVolume);
		if (alarmAudio) alarmAudio.volume = alarmVolume / 100;
	}

	function restoreState() {
		updateFormat(format === '24' ? '24' : '12');
		if (alarm) {
			els.cancel.disabled = false;
			setStatus('set', `Alarm set for ${displayAlarm()}`, 'Your alarm will ring at the next occurrence.');
		}
	}

	populateSelects();
	els.volume.value = alarmVolume;
	updateVolume();
	restoreState();
	updateClock();
	window.setInterval(updateClock, 1000);
	els.form.addEventListener('submit', setAlarm);
	els.cancel.addEventListener('click', cancelAlarm);
	els.stop.addEventListener('click', stopAlarm);
	els.snooze.addEventListener('click', snoozeAlarm);
	els.formatButtons.forEach((button) => button.addEventListener('click', () => updateFormat(button.dataset.format)));
	els.enableSound.addEventListener('click', enableSound);
	els.testSound.addEventListener('click', testAlarmSound);
	els.volume.addEventListener('input', updateVolume);
	document.addEventListener('pointerdown', initializeAudio, {
		once: true
	});
	document.addEventListener('keydown', initializeAudio, {
		once: true
	});
})();