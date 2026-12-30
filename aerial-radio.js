const $ = selector => document.querySelector(selector);
const SND = {on:true};
$('#sndBtn').addEventListener('click',e=>{SND.on=!SND.on;e.currentTarget.setAttribute('aria-pressed',String(SND.on));e.currentTarget.textContent=SND.on?'Sound':'Muted';});
function applyRadioVolume() { radioAudio.volume = Number(volumeControl.value) / 100; }

const radioTracks = [{"title": "Porch Light", "station": "West Side 94.7", "file": "music/track_01.m4a", "seconds": 254.232}, {"title": "After the Whistle", "station": "West Side 94.7", "file": "music/track_02.m4a", "seconds": 251.064}, {"title": "Pager at Midnight", "station": "Division 88.3", "file": "music/track_03.m4a", "seconds": 246.924}, {"title": "South of Twenty-Eighth", "station": "Division 88.3", "file": "music/track_04.m4a", "seconds": 251.964}, {"title": "Bridge Traffic", "station": "Grand River 102.1", "file": "music/track_05.m4a", "seconds": 249.948}, {"title": "Chrome and Velvet", "station": "Grand River 102.1", "file": "music/track_06.m4a", "seconds": 251.496}, {"title": "Alley Amp", "station": "Fulton 97.5", "file": "music/track_07.m4a", "seconds": 249.444}, {"title": "Last Call on Fulton", "station": "Fulton 97.5", "file": "music/track_08.m4a", "seconds": 248.328}, {"title": "River Circuit", "station": "Belknap 103.9", "file": "music/track_09.m4a", "seconds": 244.98}, {"title": "Belknap in Blue", "station": "Belknap 103.9", "file": "music/track_10.m4a", "seconds": 248.544}, {"title": "Coffee on Monroe", "station": "Calder 90.5", "file": "music/track_11.m4a", "seconds": 244.26}, {"title": "Painted Steel", "station": "Calder 90.5", "file": "music/track_12.m4a", "seconds": 255.528}, {"title": "Two Lanes West", "station": "Leonard 93.3", "file": "music/track_13.m4a", "seconds": 253.188}, {"title": "Gas Station Sunrise", "station": "Leonard 93.3", "file": "music/track_14.m4a", "seconds": 245.592}, {"title": "Backyard Lights", "station": "Baxter 99.1", "file": "music/track_15.m4a", "seconds": 245.952}, {"title": "Baxter Block Party", "station": "Baxter 99.1", "file": "music/track_16.m4a", "seconds": 250.272}];
// Shared by street and overhead. The generator supplies radioTracks from music/playlist.json.
const radioButton = $('#radioButton'), radioPanel = $('#radioPanel'), songLabel = $('#songTitle');
const stationSelect = $('#stationSelect'), volumeControl = $('#musicVolume'), musicToggle = $('#musicToggle');
const radioAudio = new Audio();
radioAudio.preload = 'none';
function savedMusic(key, fallback) {
  try { return localStorage.getItem('gr2009.music.' + key) ?? fallback; } catch { return fallback; }
}
function rememberMusic(key, value) {
  try { localStorage.setItem('gr2009.music.' + key, value); } catch {}
}

let activated = false, musicEnabled = savedMusic('enabled', 'yes') === 'yes';
let currentTrack = null, remainingTracks = [], mediaReady = false, selection = 0;
const unavailable = new Set();
const savedVolume = Number(savedMusic('volume', '.23'));
radioAudio.volume = Number.isFinite(savedVolume) ? Math.max(0, Math.min(1, savedVolume)) : .23;
volumeControl.value = Math.round(100 * radioAudio.volume);
for (const station of new Set(radioTracks.map(track => track.station))) stationSelect.add(new Option(station, station));

function refillRadio() {
  remainingTracks = radioTracks.filter(track => (!stationSelect.value || track.station === stationSelect.value) && !unavailable.has(track.file));
  // Fisher–Yates. Pop from the end so both natural endings and skips consume the same round.
  for (let i = remainingTracks.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [remainingTracks[i], remainingTracks[j]] = [remainingTracks[j], remainingTracks[i]];
  }
  const last = remainingTracks.length - 1;
  const previous = currentTrack ? currentTrack.file : savedMusic('lastPlayed', '');
  if (last > 0 && remainingTracks[last].file === previous) {
    const j = Math.floor(Math.random() * last);
    [remainingTracks[last], remainingTracks[j]] = [remainingTracks[j], remainingTracks[last]];
  }
}
function radioLabel() {
  const title = currentTrack?.title || 'Music unavailable';
  songLabel.textContent = currentTrack ? currentTrack.station + ' · ' + title : 'Music unavailable. Try Next track to retry.';
  musicToggle.textContent = musicEnabled ? 'Pause music' : 'Play music';
  radioButton.title = (musicEnabled ? 'Music' : 'Music paused') + ' · ' + title;
}
function playMusic() {
  if (!currentTrack || GRSession.paused || !activated || !musicEnabled || !SND.on || document.hidden) {
    reviewStopID();radioAudio.pause();
    return;
  }
  if (!mediaReady) {
    radioAudio.src = currentTrack.file;
    mediaReady = true;
  }
  const token = selection;
  radioAudio.play().catch(err => {
    if (token === selection && err.name !== 'AbortError' && err.name !== 'NotAllowedError') {
      songLabel.textContent = 'Music unavailable · ' + currentTrack.title;
    }
  });
}
// Short station identification over the new song on occasional natural transitions.
// Separate original voice files leave the soundtrack's shuffle round and track metadata intact.
const reviewStationIDs=['West Side 94.7','Division 88.3','Grand River 102.1','Fulton 97.5','Belknap 103.9','Calder 90.5','Leonard 93.3','Baxter 99.1'];
let reviewAnnouncer=null,reviewCompleted=0;
function reviewStopID(){if(reviewAnnouncer){reviewAnnouncer.pause();reviewAnnouncer=null;}}
function reviewRadioID(){
  if(++reviewCompleted%3!==1||!currentTrack||GRSession.paused||!SND.on||!musicEnabled||!activated||document.hidden)return;
  const i=reviewStationIDs.indexOf(currentTrack.station);if(i<0)return;
  const audio=new Audio();reviewAnnouncer=audio;audio.src='radio-id/station-'+(i+1)+'.mp3';
  audio.volume=Math.min(1,radioAudio.volume*1.13);
  audio.addEventListener('ended',()=>{if(reviewAnnouncer===audio)reviewAnnouncer=null;});
  audio.play().catch(()=>{if(reviewAnnouncer===audio)reviewAnnouncer=null;});
}

function nextTrack() {
  reviewStopID();
  if (!remainingTracks.length) refillRadio();
  currentTrack = remainingTracks.pop() || null;
  selection++;
  mediaReady = false;
  radioLabel();
  playMusic();
}
radioAudio.addEventListener('ended', () => { if(mediaReady){nextTrack();reviewRadioID();} });
radioAudio.addEventListener('playing', () => {
  if (mediaReady && currentTrack) { rememberMusic('lastPlayed', currentTrack.file); radioLabel(); }
});
radioAudio.addEventListener('error', () => {
  if (!mediaReady || !currentTrack) return;
  unavailable.add(currentTrack.file);
  nextTrack();
});
function beginRadio(event) {
  if (event.target.closest?.('#radioPanel,#radioButton,#sndBtn')) return;
  if (!activated || radioAudio.paused) { activated = true; playMusic(); }
}
addEventListener('keydown', beginRadio);
addEventListener('pointerdown', beginRadio);
addEventListener('pointerup', beginRadio);
radioButton.onclick = () => {
  radioPanel.hidden = !radioPanel.hidden;
  radioButton.setAttribute('aria-expanded', String(!radioPanel.hidden));
  activated = true;
  radioLabel();
  playMusic();
};
musicToggle.onclick = () => {
  activated = true;
  musicEnabled = !musicEnabled;
  rememberMusic('enabled', musicEnabled ? 'yes' : 'no');
  if (musicEnabled && !currentTrack) { unavailable.clear(); nextTrack(); }
  else { radioLabel(); playMusic(); }
};
$('#radioNext').onclick = () => { activated = true; if (!currentTrack) unavailable.clear(); nextTrack(); };
$('#radioClose').onclick = () => { radioPanel.hidden = true; radioButton.setAttribute('aria-expanded', 'false'); };
stationSelect.onchange = () => { activated = true; remainingTracks = []; unavailable.clear(); nextTrack(); };
volumeControl.oninput = () => { rememberMusic('volume', String(Number(volumeControl.value) / 100)); applyRadioVolume(); };
$('#sndBtn').addEventListener('click', () => { activated = true; playMusic(); });
document.addEventListener('visibilitychange', playMusic);
volumeControl.addEventListener('input',()=>{if(reviewAnnouncer)reviewAnnouncer.volume=Math.min(1,radioAudio.volume*1.13);});
radioPanel.addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'Escape') $('#radioClose').click(); });
nextTrack();
