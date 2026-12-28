// The script of the timeline on a person page.
//
// The page works without it: the cards scroll sideways, the filter chips filter, and a card opens its list view.
// With it, a card opens its story ribbon: the items of the appearance one after another, each in a frame, with
// progress bars across the top. It also adds the row's arrows, which show only when the row holds more cards than
// fit. It reads nothing about the visitor. The only thing it talks to is the YouTube player it puts in a frame: it
// tells that player to play, pause and turn its sound on or off, and hears when a video ends.
// It keeps one thing, and only in the visitor's own browser: when an organizer sends an invitation, the event's
// details stay in that tab until it is closed, so the next invitation to another speaker starts with them filled
// in (her note of December 28, 2026). Nothing about the organizer is kept, and nothing is sent anywhere.

// ------------------------------------------------------------------------------------------------ the parts with no page in them

// How long a picture stays before the ribbon moves on, in seconds.
export const PICTURE_SECONDS = 6;
const PLAYER = 'https://www.youtube-nocookie.com';

// Where the ribbon goes from one frame: the next or the previous one. Before the first it stays on the first.
// After the last it closes, which is -1.
export function step(index, count, direction) {
  const next = index + direction;
  if (next < 0) return 0;
  return next >= count ? -1 : next;
}

// The address of YouTube's no-cookie player for one video: it starts by itself with the sound off, plays in
// the frame on a phone, and answers this page's messages.
export function playerAddress(video, origin, start) {
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(video)) return null;
  // Where this person starts speaking in the recording, in seconds, when the page gave one.
  const at = /^[1-9][0-9]{0,4}$/.test(String(start ?? '')) ? `&start=${start}` : '';
  return `${PLAYER}/embed/${video}?enablejsapi=1&autoplay=1&mute=1&playsinline=1&rel=0&origin=${encodeURIComponent(origin)}${at}`;
}

// What the page says to the player: that it is listening, and what to do.
export const LISTENING = JSON.stringify({ event: 'listening', id: 'tl', channel: 'widget' });
export const command = (func) => JSON.stringify({ event: 'command', func, args: [] });

// What the player says back, read down to what the ribbon uses: whether the video ended, and how far along it is.
// The player gives the video's length once, in its first answers, and the time in every later one.
export function readPlayer(data) {
  let message = data;
  if (typeof data === 'string') {
    try {
      message = JSON.parse(data);
    } catch {
      return null;
    }
  }
  const info = message && typeof message === 'object' ? message.info : null;
  if (!info || typeof info !== 'object') return null;
  return {
    ended: info.playerState === 0,
    time: typeof info.currentTime === 'number' ? info.currentTime : null,
    duration: typeof info.duration === 'number' && info.duration > 0 ? info.duration : null,
  };
}

// What a tap on a picture means, from where it fell across the picture: the left third goes back, the rest goes
// on, as in stories.
export function tap(x, width) {
  return width > 0 && x < width / 3 ? -1 : 1;
}

// What a swipe means, from how far the finger moved: left is next, right is back, down closes.
export function swipe(dx, dy) {
  if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.5) return dx < 0 ? 'next' : 'previous';
  return dy >= 90 && dy > Math.abs(dx) * 1.5 ? 'close' : null;
}

// ------------------------------------------------------------------------------------------------ the row's arrows

function arrows() {
  for (const scroller of document.querySelectorAll('.tl-scroll')) {
    const row = scroller.querySelector('.tl-row');
    const earlier = scroller.querySelector('.tl-prev');
    const later = scroller.querySelector('.tl-next');
    if (!row || !earlier || !later) continue;
    // The row starts at its right end, the newest work, and its position counts from there.
    const update = () => {
      const hidden = row.scrollWidth - row.clientWidth;
      const fromNewest = Math.abs(row.scrollLeft);
      earlier.hidden = hidden <= 4 || fromNewest >= hidden - 4;
      later.hidden = hidden <= 4 || fromNewest <= 4;
    };
    const move = (direction) => row.scrollBy({ left: direction * Math.max(240, row.clientWidth * 0.8), behavior: 'smooth' });
    earlier.addEventListener('click', () => move(-1));
    later.addEventListener('click', () => move(1));
    row.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    for (const choice of document.querySelectorAll('.tl-f')) choice.addEventListener('change', () => requestAnimationFrame(update));
    update();
  }
}

// A row of the hub layout: four or more cards under one heading, newest on the left. The row starts at its left
// end and its position counts from there.
function rows() {
  for (const scroller of document.querySelectorAll('.hb-scroll')) {
    const row = scroller.querySelector('.hb-cards');
    const newer = scroller.querySelector('.hb-prev');
    const older = scroller.querySelector('.hb-next');
    if (!row || !newer || !older) continue;
    const update = () => {
      const hidden = row.scrollWidth - row.clientWidth;
      newer.hidden = hidden <= 4 || row.scrollLeft <= 4;
      older.hidden = hidden <= 4 || row.scrollLeft >= hidden - 4;
    };
    const move = (direction) => row.scrollBy({ left: direction * Math.max(240, row.clientWidth * 0.8), behavior: 'smooth' });
    newer.addEventListener('click', () => move(-1));
    older.addEventListener('click', () => move(1));
    row.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }
}

// ------------------------------------------------------------------------------------------------ the list view

// A list view that closes stops what it was playing.
function stopList(panel) {
  for (const media of panel.querySelectorAll('audio')) media.pause();
  for (const video of panel.querySelectorAll('details.player[open]')) {
    video.open = false;
    // The frame is put back as it was before it was opened: a new frame that has loaded nothing, so nothing
    // plays. Loading the same address again would start the video out of sight, because the address asks the
    // player to play at once.
    const frame = video.querySelector('iframe');
    if (frame) frame.replaceWith(frame.cloneNode(false));
  }
}

const hasPopover = () => typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype;

function showList(panel) {
  if (hasPopover()) panel.showPopover();
  else panel.classList.add('is-open');
}

function lists() {
  for (const panel of document.querySelectorAll('.tl-panel')) {
    if (hasPopover()) {
      panel.addEventListener('toggle', (event) => {
        if (event.newState === 'closed') stopList(panel);
      });
      continue;
    }
    // A browser without panels of its own: the card's button and the list's Close button show and hide it.
    for (const button of document.querySelectorAll(`[popovertarget="${panel.id}"]`)) {
      button.addEventListener('click', () => {
        const open = button.getAttribute('popovertargetaction') !== 'hide' && !panel.classList.contains('is-open');
        panel.classList.toggle('is-open', open);
        if (!open) stopList(panel);
      });
    }
  }
}

// ------------------------------------------------------------------------------------------------ the story ribbon

function ribbon(dialog) {
  const frames = [...dialog.querySelectorAll('.tl-frame')];
  const bars = [...dialog.querySelectorAll('.tl-rb-bars i')];
  const pauseButton = dialog.querySelector('.tl-rb-pause');
  const muteButton = dialog.querySelector('.tl-rb-mute');
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  let at = -1;
  let paused = false;
  let muted = true;
  let held = false; // the viewer pressed Read or Listen, so this frame stays until they move on
  let elapsed = 0;
  let last = 0;
  let tick = 0;
  let player = null; // the YouTube frame of the video now showing
  let heard = false; // the player has answered
  let length = 0; // the video's length in seconds, once the player has said it
  let knock = 0;
  let audio = null; // the episode now playing

  const fill = (index, part) => {
    if (bars[index]) bars[index].style.width = `${Math.max(0, Math.min(1, part)) * 100}%`;
  };
  const tell = (func) => {
    if (player && player.contentWindow) player.contentWindow.postMessage(command(func), PLAYER);
  };
  const showButtons = () => {
    pauseButton.setAttribute('aria-pressed', String(paused));
    pauseButton.setAttribute('aria-label', paused ? 'Play' : 'Pause');
    muteButton.setAttribute('aria-pressed', String(muted));
    muteButton.setAttribute('aria-label', muted ? 'Turn the sound on' : 'Turn the sound off');
  };

  const leave = () => {
    cancelAnimationFrame(tick);
    clearInterval(knock);
    if (player) player.remove();
    player = null;
    heard = false;
    length = 0;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    audio = null;
    held = false;
  };

  // A picture stays for a few seconds, unless the ribbon is paused or the viewer pressed its button.
  const count = (now) => {
    if (!paused && !held) elapsed += now - last;
    last = now;
    if (!held) fill(at, elapsed / (PICTURE_SECONDS * 1000));
    if (elapsed >= PICTURE_SECONDS * 1000) go(1);
    else tick = requestAnimationFrame(count);
  };

  const show = (index) => {
    leave();
    at = index;
    frames.forEach((frame, i) => {
      frame.hidden = i !== at;
      fill(i, i < at ? 1 : 0);
    });
    const frame = frames[at];
    const kind = frame.dataset.kind;
    // The styles read these two: what kind of frame is showing, and whether there is one before it.
    dialog.dataset.now = kind;
    dialog.dataset.first = String(at === 0);
    const address = kind === 'video' ? playerAddress(frame.dataset.video || '', location.origin, frame.dataset.start) : null;
    if (address) {
      // The video plays in the frame, from YouTube's no-cookie player, with the sound off. The frame's request
      // says which site embeds it and nothing more, which the player needs to start at all.
      player = document.createElement('iframe');
      player.className = 'tl-player';
      player.title = frame.querySelector('.tl-frame-title')?.textContent || 'Video';
      player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      player.allowFullscreen = true;
      player.referrerPolicy = 'strict-origin-when-cross-origin';
      player.src = address;
      const mine = player;
      mine.addEventListener('load', () => {
        // The player answers once it knows someone is listening. It is told until it does.
        let tries = 0;
        knock = setInterval(() => {
          if (player !== mine || heard || ++tries > 20) return clearInterval(knock);
          mine.contentWindow.postMessage(LISTENING, PLAYER);
        }, 400);
      });
      frame.querySelector('.tl-stage').appendChild(player);
      return;
    }
    elapsed = 0;
    last = performance.now();
    tick = requestAnimationFrame(count);
  };

  const close = () => {
    leave();
    at = -1;
    if (dialog.open) dialog.close();
  };
  function go(direction) {
    const next = step(at, frames.length, direction);
    if (next === -1) close();
    else show(next);
  }

  // What the player says: how far along the video is, and that it ended, which moves the ribbon on.
  window.addEventListener('message', (event) => {
    if (!player || event.source !== player.contentWindow || event.origin !== PLAYER) return;
    const said = readPlayer(event.data);
    if (!said) return;
    if (!heard) {
      heard = true;
      if (!muted) tell('unMute');
      if (paused) tell('pauseVideo');
    }
    if (said.duration !== null) length = said.duration;
    if (said.time !== null && length > 0) fill(at, said.time / length);
    if (said.ended) go(1);
  });

  pauseButton.addEventListener('click', () => {
    paused = !paused;
    showButtons();
    tell(paused ? 'pauseVideo' : 'playVideo');
    if (audio) paused ? audio.pause() : audio.play().catch(() => undefined);
  });
  muteButton.addEventListener('click', () => {
    muted = !muted;
    showButtons();
    tell(muted ? 'mute' : 'unMute');
    if (audio) audio.muted = muted;
  });
  dialog.querySelector('.tl-rb-close').addEventListener('click', close);
  dialog.querySelector('.tl-rb-next').addEventListener('click', () => go(1));
  dialog.querySelector('.tl-rb-prev').addEventListener('click', () => go(-1));
  dialog.querySelector('.tl-rb-all').addEventListener('click', (event) => {
    const list = document.getElementById(event.currentTarget.dataset.panel);
    close();
    if (list) showList(list);
  });
  // Escape closes a dialog by itself. Whatever closes it, what was playing stops.
  dialog.addEventListener('close', () => {
    leave();
    at = -1;
  });

  for (const frame of frames) {
    // A tap on a picture goes on, or back when it falls on the left third. A video belongs to its player:
    // nothing of this page's sits in front of it, which YouTube's rules for embedded players require, so a
    // video is moved past with the arrows beside it, the keys, or a swipe outside it.
    const stage = frame.querySelector('.tl-stage');
    stage.addEventListener('click', (event) => {
      if (frame.dataset.kind === 'video') return;
      const box = stage.getBoundingClientRect();
      go(tap(event.clientX - box.left, box.width));
    });
    // "Read" opens the article in a new tab, and the ribbon waits on this frame.
    for (const link of frame.querySelectorAll('.tl-frame-go a')) link.addEventListener('click', () => {
      held = true;
    });
    // "Listen" plays the episode in the frame, with its sound on. The bar follows it, and its end moves on.
    const listen = frame.querySelector('.tl-listen');
    const sound = frame.querySelector('audio');
    if (listen && sound) {
      listen.addEventListener('click', () => {
        if (audio === sound && !sound.paused) {
          sound.pause();
          listen.textContent = 'Listen';
          return;
        }
        held = true;
        audio = sound;
        muted = false;
        paused = false;
        sound.muted = false;
        showButtons();
        sound.play().catch(() => undefined);
        listen.textContent = 'Pause';
      });
      sound.addEventListener('timeupdate', () => {
        if (audio === sound && sound.duration > 0) fill(at, sound.currentTime / sound.duration);
      });
      sound.addEventListener('ended', () => {
        if (audio === sound) go(1);
      });
      sound.addEventListener('pause', () => {
        listen.textContent = 'Listen';
      });
      sound.addEventListener('play', () => {
        listen.textContent = 'Pause';
      });
    }
  }

  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') go(1);
    else if (event.key === 'ArrowLeft') go(-1);
    else if (event.key === 'm' || event.key === 'M') muteButton.click();
    else if (event.key === ' ' && !event.target.closest('button, a')) pauseButton.click();
    else return;
    event.preventDefault();
  });

  // On a phone the ribbon swipes like stories: left for the next item, right for the one before, down to close.
  let from = null;
  dialog.addEventListener('touchstart', (event) => {
    const touch = event.changedTouches[0];
    from = touch ? [touch.clientX, touch.clientY] : null;
  }, { passive: true });
  dialog.addEventListener('touchend', (event) => {
    const touch = event.changedTouches[0];
    if (!from || !touch) return;
    const move = swipe(touch.clientX - from[0], touch.clientY - from[1]);
    from = null;
    if (move === 'next') go(1);
    else if (move === 'previous') go(-1);
    else if (move === 'close') close();
  }, { passive: true });

  return {
    open(index) {
      // A visitor who asked their device for less motion gets the ribbon paused: nothing moves on by itself.
      paused = calm;
      muted = true;
      showButtons();
      dialog.showModal();
      show(Math.max(0, Math.min(frames.length - 1, index)));
    },
  };
}

function ribbons() {
  if (typeof HTMLDialogElement === 'undefined') return;
  // One ribbon for one dialog, however many buttons open it.
  const stories = new Map();
  const storyOf = (id) => {
    if (!stories.has(id)) {
      const dialog = document.getElementById(id);
      stories.set(id, dialog && dialog.querySelector('.tl-frame') ? ribbon(dialog) : null);
    }
    return stories.get(id);
  };
  // In a list view, an item's button opens the ribbon at that item (version 3). It is shown only here, because
  // without this script there is no ribbon to open.
  for (const button of document.querySelectorAll('.tl-go[data-ribbon]')) {
    const story = storyOf(button.dataset.ribbon);
    if (!story) continue;
    button.hidden = false;
    button.addEventListener('click', () => {
      const panel = button.closest('[popover]');
      if (panel && typeof panel.hidePopover === 'function') panel.hidePopover();
      story.open(Number(button.dataset.at) || 0);
    });
  }
  for (const button of document.querySelectorAll('.tl-open[data-ribbon]')) {
    const story = storyOf(button.dataset.ribbon);
    if (!story) continue;
    button.addEventListener('click', (event) => {
      // The card opens its ribbon in place of its list view, at the item that was clicked: the big picture and
      // the first line are the first item, and each small picture is an item further on.
      event.preventDefault();
      const clicked = event.target instanceof Element ? event.target.closest('[data-at]') : null;
      story.open(Number(clicked?.dataset.at ?? 0) || 0);
    });
  }
}

// ------------------------------------------------------------------------------------------------ the podcast player

// The player of an episode card in the hub layout. It is the player of the site's episode pages, drawn to fit a
// card: play and pause, a row of bars to seek on, the time, the sound, back 15 seconds, forward 30 seconds and
// the speed. Nothing is fetched until the visitor presses play.

// A time as the player writes it: 0:07, 12:40, 1:02:03.
export function clock(seconds) {
  const t = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const s = Math.floor(t % 60);
  const m = Math.floor(t / 60);
  const two = (x) => String(x).padStart(2, '0');
  return m >= 60 ? `${Math.floor(m / 60)}:${two(m % 60)}:${two(s)}` : `${m}:${two(s)}`;
}

// The heights of the bars, each between 0.16 and 1. They are made from the audio file's address, so an episode
// always draws the same shape, here and on its own page.
export function waveHeights(seed, count) {
  let x = 0;
  for (let i = 0; i < seed.length; i += 1) x = (Math.imul(x, 31) + seed.charCodeAt(i)) >>> 0;
  const out = [];
  for (let j = 0; j < count; j += 1) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    const base = 0.3 + ((x >>> 16) % 70) / 100;
    const envelope = 0.72 + 0.28 * Math.sin((j / count) * Math.PI * 3.1);
    out.push(Math.max(0.16, Math.min(1, base * envelope)));
  }
  return out;
}

// The shapes of the four signs, as the site's player draws them.
const PLAY = 'M8 5v14l11-7z';
const PAUSE = 'M6 5h4v14H6zM14 5h4v14h-4z';
const SOUND = 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.8-1-3.3-2.5-4v8c1.5-.7 2.5-2.2 2.5-4z';
const MUTED = 'M3 9v6h4l5 5V4L7 9H3zm16.6 3l2.1-2.1-1.4-1.4-2.1 2.1-2.1-2.1-1.4 1.4 2.1 2.1-2.1 2.1 1.4 1.4 2.1-2.1 2.1 2.1 1.4-1.4-2.1-2.1z';
function sign(shape) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', shape);
  svg.append(path);
  return svg;
}
const SPEEDS = [1, 1.25, 1.5, 1.75, 2];

function players() {
  const all = [];
  for (const box of document.querySelectorAll('.hb-player')) {
    const audio = box.querySelector('audio');
    if (!audio) continue;
    all.push(audio);
    const make = (tag, name, label, shape) => {
      const el = document.createElement(tag);
      el.className = name;
      if (tag === 'button') el.type = 'button';
      if (label) el.setAttribute('aria-label', label);
      if (shape) el.append(sign(shape));
      return el;
    };
    const play = make('button', 'hb-pl-play', 'Play episode', PLAY);
    const wave = make('div', 'hb-pl-wave', 'Seek');
    wave.setAttribute('role', 'slider');
    // A slider has to say where it stands, or a screen reader announces nothing: percent played, and the time in words.
    wave.setAttribute('aria-valuemin', '0');
    wave.setAttribute('aria-valuemax', '100');
    wave.setAttribute('aria-valuenow', '0');
    wave.tabIndex = 0;
    const bars = waveHeights(audio.getAttribute('src') ?? '', 30).map((h) => {
      const bar = document.createElement('i');
      bar.style.height = `${Math.round(h * 100)}%`;
      wave.append(bar);
      return bar;
    });
    const time = make('span', 'hb-pl-time');
    const mute = make('button', 'hb-pl-mute', 'Turn the sound off', SOUND);
    const row = make('div', 'hb-pl-row');
    row.append(play, wave, time, mute);
    // The three buttons are named by the words they show, so a person who speaks to the page can say what is on it.
    const back = make('button', '');
    back.textContent = 'Back 15s';
    const forward = make('button', '');
    forward.textContent = 'Forward 30s';
    const speed = make('button', '', 'Speed 1x');
    speed.textContent = '1x';
    const chips = make('div', 'hb-pl-chips');
    chips.append(back, forward, speed);
    box.append(row, chips);
    audio.removeAttribute('controls');
    box.classList.add('on');

    const paint = () => {
      const length = audio.duration || 0;
      const done = length ? Math.floor((audio.currentTime / length) * bars.length) : 0;
      bars.forEach((bar, i) => bar.classList.toggle('on', i < done));
      time.textContent = length ? `${clock(audio.currentTime)} / ${clock(length)}` : clock(audio.currentTime);
      wave.setAttribute('aria-valuenow', String(length ? Math.round((audio.currentTime / length) * 100) : 0));
      wave.setAttribute('aria-valuetext', length ? `${clock(audio.currentTime)} of ${clock(length)}` : clock(audio.currentTime));
    };
    play.addEventListener('click', () => {
      if (!audio.paused) return audio.pause();
      // One episode at a time.
      for (const other of all) if (other !== audio) other.pause();
      return audio.play().catch(() => undefined);
    });
    audio.addEventListener('play', () => {
      play.replaceChildren(sign(PAUSE));
      play.setAttribute('aria-label', 'Pause');
    });
    audio.addEventListener('pause', () => {
      play.replaceChildren(sign(PLAY));
      play.setAttribute('aria-label', 'Play episode');
    });
    audio.addEventListener('timeupdate', paint);
    audio.addEventListener('loadedmetadata', paint);
    audio.addEventListener('ended', () => {
      audio.currentTime = 0;
      paint();
    });
    wave.addEventListener('click', (event) => {
      const r = wave.getBoundingClientRect();
      if (audio.duration && r.width > 0) audio.currentTime = Math.max(0, Math.min(1, (event.clientX - r.left) / r.width)) * audio.duration;
      paint();
    });
    wave.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') audio.currentTime += 10;
      if (event.key === 'ArrowLeft') audio.currentTime -= 10;
    });
    mute.addEventListener('click', () => {
      audio.muted = !audio.muted;
      mute.replaceChildren(sign(audio.muted ? MUTED : SOUND));
      mute.setAttribute('aria-label', audio.muted ? 'Turn the sound on' : 'Turn the sound off');
    });
    back.addEventListener('click', () => {
      audio.currentTime = Math.max(0, audio.currentTime - 15);
    });
    forward.addEventListener('click', () => {
      audio.currentTime = Math.min(audio.duration || 1e9, audio.currentTime + 30);
    });
    speed.addEventListener('click', () => {
      const next = SPEEDS[(SPEEDS.indexOf(audio.playbackRate) + 1) % SPEEDS.length] ?? 1;
      audio.playbackRate = next;
      speed.textContent = `${next}x`;
      speed.setAttribute('aria-label', `Speed ${next}x`);
    });
    paint();
  }
}

// The details of an event that stay for the organizer's next invitation in the same tab: its name, link, dates,
// place and format (her list of December 28, 2026). Not the organizer's name, organization or email address, and
// nothing that differs from one speaker to the next.
export const EVENT_FIELDS = ['event_name', 'event_link', 'event_date', 'answer_by', 'attendance', 'venue', 'city', 'time_zone', 'format'];
const KEPT_EVENT = 'invitation-event';

// What is kept of a set of form values, or filled in from what was kept: the event's fields only, each a string
// of ordinary length. Anything else in the store is dropped.
export function eventDetails(values) {
  const kept = {};
  if (values === null || typeof values !== 'object') return kept;
  for (const name of EVENT_FIELDS) {
    const value = values[name];
    if (typeof value === 'string' && value.trim() !== '' && value.length <= 700) kept[name] = value;
  }
  return kept;
}

function eventMemory(form) {
  const inputs = form.querySelector('form');
  if (!inputs || !inputs.getAttribute('action')) return;
  let store = null;
  try { store = window.sessionStorage; } catch { return; }
  try {
    const kept = eventDetails(JSON.parse(store.getItem(KEPT_EVENT) ?? 'null'));
    for (const [name, value] of Object.entries(kept)) {
      const field = inputs.elements[name];
      if (field && !field.value) field.value = value;
    }
  } catch { /* nothing was kept, or it could not be read */ }
  inputs.addEventListener('submit', () => {
    const values = {};
    for (const name of EVENT_FIELDS) values[name] = inputs.elements[name]?.value;
    try { store.setItem(KEPT_EVENT, JSON.stringify(eventDetails(values))); } catch { /* the browser keeps nothing: the next form starts empty */ }
  });
}

// "Invite to speak" in the header opens the invitation form, which is the last thing on the page and closed until
// then. A page that was opened at the form's address opens it too. "Close this form" closes it. Without this
// script the link still goes to the form, and the visitor opens it by its heading.
function invitation() {
  const form = document.getElementById('invite');
  if (!form || form.tagName !== 'DETAILS') return;
  eventMemory(form);
  const open = () => { form.open = true; };
  if (location.hash === '#invite') open();
  window.addEventListener('hashchange', () => { if (location.hash === '#invite') open(); });
  for (const link of document.querySelectorAll('a[href="#invite"]')) {
    link.addEventListener('click', (event) => {
      if (!link.hasAttribute('data-invite-close')) return open();
      event.preventDefault();
      form.open = false;
      form.scrollIntoView({ block: 'nearest' });
    });
  }
}

if (typeof document !== 'undefined') {
  arrows();
  rows();
  lists();
  ribbons();
  players();
  invitation();
}
