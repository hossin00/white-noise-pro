import { useState, useEffect, useRef } from 'react'
import { Play, Pause, Volume2, Timer, Wind, Waves, Music, Coffee, Zap, Cloud, Moon, Settings, X } from 'lucide-react'

const ACCENT = '#6366F1'

interface Sound {
  id: string
  label: string
  emoji: string
  color: string
  frequency: 'white' | 'pink' | 'brown' | 'binaural'
  volume: number
  active: boolean
}

const INITIAL_SOUNDS: Sound[] = [
  { id: 'rain', label: 'Rain', emoji: '🌧️', color: '#60A5FA', frequency: 'pink', volume: 0.5, active: false },
  { id: 'ocean', label: 'Ocean', emoji: '🌊', color: '#0EA5E9', frequency: 'brown', volume: 0.5, active: false },
  { id: 'wind', label: 'Forest', emoji: '🌲', color: '#22C55E', frequency: 'white', volume: 0.5, active: false },
  { id: 'thunder', label: 'Thunder', emoji: '⛈️', color: '#818CF8', frequency: 'brown', volume: 0.5, active: false },
  { id: 'fire', label: 'Fireplace', emoji: '🔥', color: '#F97316', frequency: 'brown', volume: 0.5, active: false },
  { id: 'cafe', label: 'Café', emoji: '☕', color: '#A78BFA', frequency: 'pink', volume: 0.5, active: false },
  { id: 'night', label: 'Crickets', emoji: '🦗', color: '#4ADE80', frequency: 'pink', volume: 0.5, active: false },
  { id: 'fan', label: 'Fan', emoji: '💨', color: '#94A3B8', frequency: 'white', volume: 0.5, active: false },
  { id: 'pink', label: 'Pink Noise', emoji: '🎵', color: '#F472B6', frequency: 'pink', volume: 0.5, active: false },
  { id: 'brown', label: 'Brown Noise', emoji: '🟫', color: '#D97706', frequency: 'brown', volume: 0.5, active: false },
  { id: 'white', label: 'White Noise', emoji: '⬜', color: '#E2E8F0', frequency: 'white', volume: 0.5, active: false },
  { id: 'space', label: 'Space', emoji: '🌌', color: '#6366F1', frequency: 'binaural', volume: 0.5, active: false },
]

const TIMER_OPTIONS = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120]

// Web Audio API noise generator
function createNoise(ctx: AudioContext, type: Sound['frequency'], volume: number): { source: AudioNode, gain: GainNode } {
  const bufferSize = 4096
  const gain = ctx.createGain()
  gain.gain.value = volume * 0.3

  if (type === 'binaural') {
    // Binaural-like: two slightly detuned oscillators
    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    osc1.frequency.value = 40
    osc2.frequency.value = 44
    osc1.connect(gain)
    osc2.connect(gain)
    osc1.start()
    osc2.start()
    gain.connect(ctx.destination)
    return { source: osc1, gain }
  }

  const processor = ctx.createScriptProcessor(bufferSize, 1, 1)
  let lastOut = 0

  processor.onaudioprocess = (e) => {
    const output = e.outputBuffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1
      if (type === 'white') {
        output[i] = white
      } else if (type === 'pink') {
        // Simple pink noise approximation
        output[i] = (white + lastOut * 0.98) / 1.98
        lastOut = output[i]
      } else {
        // Brown noise
        lastOut += 0.02 * white
        lastOut = Math.max(-1, Math.min(1, lastOut))
        output[i] = lastOut * 3.5
      }
    }
  }

  processor.connect(gain)
  gain.connect(ctx.destination)
  return { source: processor, gain }
}

export default function App() {
  const [sounds, setSounds] = useState<Sound[]>(INITIAL_SOUNDS)
  const [playing, setPlaying] = useState(false)
  const [masterVolume, setMasterVolume] = useState(0.7)
  const [timerMinutes, setTimerMinutes] = useState(0)
  const [timeLeft, setTimeLeft] = useState(0)
  const [showTimer, setShowTimer] = useState(false)
  const [showMix, setShowMix] = useState<string | null>(null)

  const audioCtxRef = useRef<AudioContext | null>(null)
  const masterGainRef = useRef<GainNode | null>(null)
  const nodesRef = useRef<Record<string, { source: AudioNode, gain: GainNode }>>({})
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  function getCtx() {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
      masterGainRef.current = audioCtxRef.current.createGain()
      masterGainRef.current.gain.value = masterVolume
      masterGainRef.current.connect(audioCtxRef.current.destination)
    }
    return audioCtxRef.current
  }

  function startSound(sound: Sound) {
    const ctx = getCtx()
    if (ctx.state === 'suspended') ctx.resume()
    if (nodesRef.current[sound.id]) return
    const node = createNoise(ctx, sound.frequency, sound.volume)
    // Connect to master gain instead of destination directly
    node.gain.disconnect()
    node.gain.connect(masterGainRef.current!)
    nodesRef.current[sound.id] = node
  }

  function stopSound(id: string) {
    const node = nodesRef.current[id]
    if (!node) return
    try {
      node.gain.gain.setTargetAtTime(0, audioCtxRef.current!.currentTime, 0.1)
      setTimeout(() => {
        try {
          node.source.disconnect()
          node.gain.disconnect()
        } catch {}
        delete nodesRef.current[id]
      }, 300)
    } catch {
      delete nodesRef.current[id]
    }
  }

  function toggleSound(id: string) {
    setSounds(prev => prev.map(s => {
      if (s.id !== id) return s
      const willBeActive = !s.active
      if (willBeActive && playing) {
        startSound({ ...s, active: true })
      } else if (!willBeActive) {
        stopSound(id)
      }
      return { ...s, active: willBeActive }
    }))
  }

  function togglePlaying() {
    const ctx = getCtx()
    if (!playing) {
      if (ctx.state === 'suspended') ctx.resume()
      sounds.filter(s => s.active).forEach(s => startSound(s))
      setPlaying(true)
    } else {
      sounds.filter(s => s.active).forEach(s => stopSound(s.id))
      setPlaying(false)
    }
  }

  function updateVolume(id: string, vol: number) {
    setSounds(prev => prev.map(s => s.id === id ? { ...s, volume: vol } : s))
    const node = nodesRef.current[id]
    if (node) {
      node.gain.gain.setTargetAtTime(vol * 0.3, audioCtxRef.current!.currentTime, 0.1)
    }
  }

  function updateMasterVolume(vol: number) {
    setMasterVolume(vol)
    if (masterGainRef.current) {
      masterGainRef.current.gain.setTargetAtTime(vol, audioCtxRef.current!.currentTime, 0.1)
    }
  }

  function startTimer(mins: number) {
    if (timerRef.current) clearInterval(timerRef.current)
    if (mins === 0) { setTimeLeft(0); return }
    setTimeLeft(mins * 60)
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current!)
          setPlaying(false)
          sounds.filter(s => s.active).forEach(s => stopSound(s.id))
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (audioCtxRef.current) audioCtxRef.current.close()
    }
  }, [])

  const activeSounds = sounds.filter(s => s.active)

  function formatTime(secs: number) {
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${m}:${String(s).padStart(2, '0')}`
  }

  return (
    <div style={{ fontFamily: 'Inter, sans-serif', background: '#09090F', minHeight: '100vh', color: '#F5F5F5' }}>
      {/* Header */}
      <div style={{ background: '#0F0F1A', padding: '24px 20px 20px', borderBottom: '1px solid #1A1A2E' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>White Noise Pro</div>
            <div style={{ fontSize: 12, color: '#666' }}>Focus · Sleep · Relax</div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {timeLeft > 0 && (
              <div style={{ background: '#1A1A2E', borderRadius: 8, padding: '6px 12px', fontSize: 13, color: ACCENT, fontWeight: 600 }}>
                {formatTime(timeLeft)}
              </div>
            )}
            <button onClick={() => setShowTimer(t => !t)}
              style={{ background: showTimer ? ACCENT + '33' : '#1A1A2E', border: showTimer ? `1px solid ${ACCENT}` : 'none', borderRadius: 8, padding: '8px 10px', cursor: 'pointer', color: ACCENT }}>
              <Timer size={16} />
            </button>
          </div>
        </div>

        {/* Master play + volume */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button onClick={togglePlaying}
            style={{ width: 56, height: 56, borderRadius: '50%', background: playing ? ACCENT : '#1A1A2E', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all .2s', boxShadow: playing ? `0 0 20px ${ACCENT}44` : 'none' }}>
            {playing ? <Pause size={24} color="#fff" /> : <Play size={24} color={playing ? '#fff' : ACCENT} fill={ACCENT} />}
          </button>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Volume2 size={13} color="#888" />
                <span style={{ fontSize: 12, color: '#888' }}>Master</span>
              </div>
              <span style={{ fontSize: 12, color: '#888' }}>{Math.round(masterVolume * 100)}%</span>
            </div>
            <input type="range" min={0} max={1} step={0.01} value={masterVolume} onChange={e => updateMasterVolume(parseFloat(e.target.value))}
              style={{ width: '100%', accentColor: ACCENT }} />
          </div>
        </div>

        {/* Active sounds strip */}
        {activeSounds.length > 0 && (
          <div style={{ marginTop: 14, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {activeSounds.map(s => (
              <div key={s.id} style={{ background: s.color + '22', border: `1px solid ${s.color}66`, borderRadius: 8, padding: '3px 8px', display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                <span style={{ animation: playing ? 'pulse 1s infinite' : 'none' }}>{s.emoji}</span>
                <span style={{ color: s.color }}>{s.label}</span>
              </div>
            ))}
          </div>
        )}

        {/* Timer panel */}
        {showTimer && (
          <div style={{ marginTop: 14, background: '#1A1A2E', borderRadius: 12, padding: '14px 16px' }}>
            <div style={{ fontSize: 12, color: '#888', marginBottom: 10 }}>Auto-stop timer</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {TIMER_OPTIONS.map(mins => (
                <button key={mins} onClick={() => { setTimerMinutes(mins); startTimer(mins) }}
                  style={{ background: timerMinutes === mins ? ACCENT + '33' : '#0F0F1A', border: timerMinutes === mins ? `1px solid ${ACCENT}` : '1px solid #2A2A3E', borderRadius: 8, padding: '6px 12px', color: timerMinutes === mins ? ACCENT : '#888', fontSize: 12, cursor: 'pointer' }}>
                  {mins === 0 ? 'Off' : `${mins}m`}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sound grid */}
      <div style={{ padding: 16, maxWidth: 500, margin: '0 auto' }}>
        <div style={{ fontSize: 12, color: '#555', marginBottom: 12, fontWeight: 600 }}>TAP TO MIX SOUNDS</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {sounds.map(sound => (
            <div key={sound.id}>
              <button onClick={() => { toggleSound(sound.id); if (sound.active) setShowMix(null); else setShowMix(sound.id) }}
                style={{
                  width: '100%', aspectRatio: '1', borderRadius: 16,
                  background: sound.active ? sound.color + '22' : '#0F0F1A',
                  border: sound.active ? `2px solid ${sound.color}` : '2px solid #1A1A2E',
                  cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6,
                  transition: 'all .2s', boxShadow: sound.active && playing ? `0 0 16px ${sound.color}44` : 'none',
                }}>
                <span style={{ fontSize: 28 }}>{sound.emoji}</span>
                <span style={{ fontSize: 11, color: sound.active ? sound.color : '#666', fontWeight: sound.active ? 600 : 400 }}>{sound.label}</span>
                {sound.active && playing && (
                  <div style={{ display: 'flex', gap: 2 }}>
                    {[0, 1, 2].map(i => (
                      <div key={i} style={{ width: 3, height: 8 + i * 4, background: sound.color, borderRadius: 2, animation: `wave ${0.6 + i * 0.1}s ease-in-out infinite alternate` }} />
                    ))}
                  </div>
                )}
              </button>
              {sound.active && showMix === sound.id && (
                <div style={{ marginTop: 6, background: '#0F0F1A', borderRadius: 10, padding: '8px 10px', border: `1px solid ${sound.color}44` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Volume2 size={11} color={sound.color} />
                    <input type="range" min={0} max={1} step={0.05} value={sound.volume}
                      onChange={e => updateVolume(sound.id, parseFloat(e.target.value))}
                      style={{ flex: 1, accentColor: sound.color }} />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {activeSounds.length === 0 && (
          <div style={{ textAlign: 'center', color: '#333', marginTop: 24, fontSize: 13 }}>
            Select sounds above then press play
          </div>
        )}
      </div>

      <style>{`
        @keyframes wave {
          from { transform: scaleY(0.6); }
          to { transform: scaleY(1.4); }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.6; }
        }
      `}</style>
    </div>
  )
}
