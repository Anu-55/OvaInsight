import React, { useState, useRef, useEffect } from 'react';

const API_URL = 'http://127.0.0.1:8000/chat';
const AUDIO_URL = 'http://127.0.0.1:8000/audio';

const LANG_VOICES = {
  English: { lang: 'en-IN' },
  'हिंदी': { lang: 'hi-IN' },
  'ಕನ್ನಡ': { lang: 'kn-IN' },
  'తెలుగు': { lang: 'te-IN' },
  'മലയാളം': { lang: 'ml-IN' },
  'தமிழ்': { lang: 'ta-IN' },
};

const QUICK = [
  'What is PCOS?',
  'Symptoms',
  'Diet advice',
  'Exercise tips',
  'Irregular periods',
  'Insulin resistance',
  'Can I get pregnant?',
  'Stress and PCOS',
  'Government schemes',
  'Best yoga poses',
  'What is AMH?',
  'LH/FSH ratio',
];

export function Chatbot({ result }) {
  const [messages, setMessages] = useState([
    {
      who: 'bot',
      text: 'Hello! I am OvaBot, your personalised PCOS health assistant. Ask me about PCOS symptoms, diet, exercise, hormones, fertility, or health support.',
      language: 'English',
    },
  ]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [listening, setListening] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [selLang, setSelLang] = useState('English');

  const bottomRef = useRef(null);
  const recogRef = useRef(null);
  const requestRef = useRef(false);

  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);
  const audioRequestRef = useRef(0);
  const audioCacheRef = useRef(new Map());
  const utteranceRef = useRef(null);
  const voicesRef = useRef([]);

  // Automatically scroll to the latest message.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: 'smooth',
    });
  }, [messages, loading]);

  // Load available browser voices.
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;

    const loadVoices = () => {
      voicesRef.current =
        window.speechSynthesis.getVoices();
    };

    loadVoices();

    window.speechSynthesis.addEventListener(
      'voiceschanged',
      loadVoices
    );

    return () => {
      window.speechSynthesis.removeEventListener(
        'voiceschanged',
        loadVoices
      );

      window.speechSynthesis.cancel();
    };
  }, []);

  // Clean up when leaving the chatbot.
  useEffect(() => {
    return () => {
      audioRequestRef.current++;

      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }

      if (audioRef.current) {
        audioRef.current.pause();
      }

      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }

      recogRef.current?.abort();

      audioCacheRef.current.clear();
    };
  }, []);

  // Stop browser speech and backend audio.
  const stopSpeaking = () => {
    audioRequestRef.current++;

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    utteranceRef.current = null;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }

    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }

    setPlaying(false);
    setAudioLoading(false);
  };

  // Remove Markdown symbols before reading.
  const cleanSpeechText = (text) => {
    return text
      .replace(/[*#_`]/g, '')
      .replace(/\n+/g, '. ')
      .trim();
  };

  // Generate backend audio and cache it.
  const prepareAudio = async (text, lang) => {
    const key = JSON.stringify([lang, text]);

    if (audioCacheRef.current.has(key)) {
      return audioCacheRef.current.get(key);
    }

    const promise = fetch(AUDIO_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        language: lang,
      }),
    })
      .then(async response => {
        if (!response.ok) {
          throw new Error('Audio generation failed.');
        }

        return await response.blob();
      })
      .catch(error => {
        audioCacheRef.current.delete(key);
        throw error;
      });

    audioCacheRef.current.set(key, promise);

    return promise;
  };

  // Backend audio fallback.
  const playBackendAudio = async (
    text,
    lang,
    requestId
  ) => {
    if (requestId !== audioRequestRef.current) return;

    setAudioLoading(true);

    try {
      const blob = await prepareAudio(text, lang);

      if (requestId !== audioRequestRef.current) return;

      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);

      audioRef.current = audio;
      audioUrlRef.current = url;

      audio.onended = () => {
        if (requestId === audioRequestRef.current) {
          stopSpeaking();
        }
      };

      audio.onerror = () => {
        if (requestId === audioRequestRef.current) {
          stopSpeaking();
          alert('Unable to play audio.');
        }
      };

      await audio.play();

      if (requestId === audioRequestRef.current) {
        setAudioLoading(false);
        setPlaying(true);
      }

    } catch (error) {
      if (requestId === audioRequestRef.current) {
        stopSpeaking();

        console.error('Backend audio error:', error);

        alert(
          'Audio failed. Check your backend and internet connection.'
        );
      }
    }
  };

  // Find a suitable browser voice.
  const findVoice = (lang) => {
    if (!('speechSynthesis' in window)) {
      return null;
    }

    const speechLang =
      LANG_VOICES[lang]?.lang || 'en-IN';

    const voices = window.speechSynthesis.getVoices();

    const target = speechLang.toLowerCase();
    const base = target.split('-')[0];

    const matchingVoices = voices.filter(
      voice =>
        voice.lang.toLowerCase().split('-')[0] === base
    );

    return (
      matchingVoices.find(
        voice =>
          voice.localService &&
          voice.lang.toLowerCase() === target
      ) ||
      matchingVoices.find(
        voice => voice.localService
      ) ||
      matchingVoices.find(
        voice => voice.lang.toLowerCase() === target
      ) ||
      matchingVoices[0] ||
      null
    );
  };

  // Read the exact selected answer.
  const speak = (text, lang = selLang) => {
    if (!text?.trim()) return;

    stopSpeaking();

    const requestId = ++audioRequestRef.current;

    const cleanText = cleanSpeechText(text);

    if (!cleanText) return;

    setPlaying(true);

    const speechLang =
      LANG_VOICES[lang]?.lang || 'en-IN';

    const voice = findVoice(lang);

    // Prefer browser speech for faster playback.
    if (
      voice &&
      'speechSynthesis' in window &&
      'SpeechSynthesisUtterance' in window
    ) {
      const utterance =
        new SpeechSynthesisUtterance(cleanText);

      utterance.voice = voice;
      utterance.lang = speechLang;
      utterance.rate = 1;
      utterance.pitch = 1;
      utterance.volume = 1;

      utteranceRef.current = utterance;

      utterance.onstart = () => {
        if (requestId === audioRequestRef.current) {
          setAudioLoading(false);
          setPlaying(true);
        }
      };

      utterance.onend = () => {
        if (requestId === audioRequestRef.current) {
          utteranceRef.current = null;
          setPlaying(false);
          setAudioLoading(false);
        }
      };

      utterance.onerror = (event) => {
        if (requestId !== audioRequestRef.current) return;

        if (
          event.error === 'canceled' ||
          event.error === 'interrupted'
        ) {
          setPlaying(false);
          setAudioLoading(false);
          return;
        }

        console.error('Browser speech error:', event.error);

        // Use backend if browser speech fails.
        playBackendAudio(
          cleanText,
          lang,
          requestId
        );
      };

      try {
        window.speechSynthesis.speak(utterance);
        return;
      } catch (error) {
        console.error('Speech error:', error);
      }
    }

    // No suitable browser voice: use gTTS.
    playBackendAudio(
      cleanText,
      lang,
      requestId
    );
  };

  // Send question to Gemini through FastAPI.
  const send = async (text) => {
    const question =
      (typeof text === 'string' ? text : input).trim();

    if (!question || requestRef.current) return;

    const currentLang = selLang;

    requestRef.current = true;

    setLoading(true);
    setInput('');

    setMessages(previous => [
      ...previous,
      {
        who: 'user',
        text: question,
      },
    ]);

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          question,
          language: currentLang,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          'Unable to get an answer from OvaBot.'
        );
      }

      const answer = data.answer;

      if (
        typeof answer !== 'string' ||
        !answer.trim()
      ) {
        throw new Error(
          'OvaBot returned an empty answer.'
        );
      }

      setMessages(previous => [
        ...previous,
        {
          who: 'bot',
          text: answer,
          language: currentLang,
        },
      ]);

      // Automatically speak if enabled.
      if (speaker) {
        speak(answer, currentLang);
      }

    } catch (error) {
      setMessages(previous => [
        ...previous,
        {
          who: 'bot',
          text:
            `Sorry, I couldn't answer right now. ${error.message}`,
          language: currentLang,
        },
      ]);

    } finally {
      requestRef.current = false;
      setLoading(false);
    }
  };

  // Voice input using browser speech recognition.
  const toggleListen = () => {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert(
        'Voice input requires Chrome or a supported browser.'
      );
      return;
    }

    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }

    stopSpeaking();

    const recognition = new SpeechRecognition();

    recognition.lang =
      LANG_VOICES[selLang]?.lang || 'en-IN';

    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = event => {
      const transcript =
        event.results[0][0].transcript;

      setInput(transcript);
      setListening(false);
    };

    recognition.onerror = () => {
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recogRef.current = recognition;

    try {
      recognition.start();
      setListening(true);
    } catch (error) {
      console.error('Voice input error:', error);
      setListening(false);
    }
  };

  // Play the latest bot answer.
  const playAudio = () => {
    const latestAnswer = [...messages]
      .reverse()
      .find(message => message.who === 'bot');

    if (latestAnswer) {
      speak(
        latestAnswer.text,
        latestAnswer.language || selLang
      );
    }
  };

  return (
    <div className="page">

      {/* Page heading */}
      <div style={{ marginBottom: 24 }}>
        <div
          className="overline"
          style={{ marginBottom: 8 }}
        >
          AI-Powered
        </div>

        <h1 style={{
          fontSize: 36,
          marginBottom: 6,
        }}>
          Health Assistant
        </h1>

        <p style={{
          color: 'var(--muted)',
          fontSize: 14,
          fontWeight: 300,
        }}>
          Ask any question about PCOS in your preferred language
        </p>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) 250px',
        gap: 20,
        alignItems: 'start',
      }}>

        {/* Chat window */}
        <div>
          <div style={{
            background: 'var(--card)',
            border: '1px solid var(--border)',
            borderRadius: 20,
            display: 'flex',
            flexDirection: 'column',
            height: 560,
            boxShadow: 'var(--shadow)',
          }}>

            {/* Chat header */}
            <div style={{
              background: 'var(--navy)',
              padding: '15px 20px',
              borderRadius: '20px 20px 0 0',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}>

              <div style={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                background: 'var(--gold)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 18,
                color: 'var(--navy)',
                fontWeight: 700,
              }}>
                O
              </div>

              <div>
                <div style={{
                  color: 'var(--cream)',
                  fontWeight: 700,
                  fontSize: 15,
                  fontFamily:
                    "'Cormorant Garamond', serif",
                }}>
                  OvaBot
                </div>

                <div style={{
                  color: 'rgba(245,240,232,.7)',
                  fontSize: 11,
                }}>
                  {loading
                    ? 'Thinking...'
                    : audioLoading
                    ? 'Preparing audio...'
                    : playing
                    ? 'Speaking...'
                    : listening
                    ? 'Listening...'
                    : 'Health Assistant · Ready'}
                </div>
              </div>

              <div style={{
                marginLeft: 'auto',
                display: 'flex',
                gap: 8,
              }}>
                <button
                  onClick={toggleListen}
                  title="Voice input"
                  style={headerButton(listening)}
                >
                  🎤
                </button>

                <button
                  onClick={() => setSpeaker(value => !value)}
                  title="Automatic audio replies"
                  style={headerButton(speaker)}
                >
                  🔊
                </button>

                {playing && (
                  <button
                    onClick={stopSpeaking}
                    title="Stop audio"
                    style={headerButton(false)}
                  >
                    ⏹
                  </button>
                )}
              </div>
            </div>

            {/* Chat messages */}
            <div style={{
              flex: 1,
              overflowY: 'auto',
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}>
              {messages.map((message, index) => (
                <div
                  key={index}
                  style={{
                    alignSelf:
                      message.who === 'user'
                        ? 'flex-end'
                        : 'flex-start',
                    maxWidth: '85%',
                    padding: '12px 16px',
                    fontSize: 13,
                    lineHeight: 1.7,
                    borderRadius:
                      message.who === 'user'
                        ? '16px 16px 4px 16px'
                        : '16px 16px 16px 4px',
                    background:
                      message.who === 'user'
                        ? 'var(--navy)'
                        : 'var(--cream)',
                    color:
                      message.who === 'user'
                        ? 'var(--cream)'
                        : 'var(--text)',
                    boxShadow:
                      '0 2px 8px rgba(0,0,0,.06)',
                    fontWeight: 300,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                  }}
                >
                  <div>{message.text}</div>

                  {message.who === 'bot' && (
                    <button
                      onClick={() =>
                        speak(
                          message.text,
                          message.language || selLang
                        )
                      }
                      title="Read this exact answer aloud"
                      style={{
                        marginTop: 8,
                        padding: '5px 9px',
                        borderRadius: 14,
                        border:
                          '1px solid var(--border)',
                        background: 'white',
                        color: 'var(--navy)',
                        cursor: 'pointer',
                        fontSize: 12,
                      }}
                    >
                      🔊 Listen to this answer
                    </button>
                  )}
                </div>
              ))}

              {loading && (
                <div style={{
                  padding: '12px 16px',
                  borderRadius: 12,
                  background: 'var(--cream)',
                  fontSize: 13,
                  color: 'var(--muted)',
                }}>
                  OvaBot is preparing your answer...
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Message input */}
            <div style={{
              padding: '14px 16px',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              gap: 8,
            }}>
              <input
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: '11px 16px',
                  border:
                    '1.5px solid var(--border)',
                  borderRadius: 25,
                  fontSize: 13,
                  fontFamily: 'inherit',
                  outline: 'none',
                  background: 'var(--cream)',
                }}
                placeholder={
                  listening
                    ? 'Listening...'
                    : 'Ask anything about PCOS...'
                }
                value={input}
                onChange={event =>
                  setInput(event.target.value)
                }
                onKeyDown={event => {
                  if (
                    event.key === 'Enter' &&
                    !event.shiftKey
                  ) {
                    event.preventDefault();
                    send();
                  }
                }}
                disabled={loading}
              />

              <button
                onClick={() => send()}
                disabled={loading || !input.trim()}
                className="btn btn-gold"
                style={{
                  borderRadius: 25,
                  padding: '10px 22px',
                }}
              >
                Send
              </button>
            </div>
          </div>

          {/* Suggested questions */}
          <div style={{ marginTop: 12 }}>
            <div style={{
              fontSize: 11,
              fontWeight: 700,
              color: 'var(--muted)',
              textTransform: 'uppercase',
              letterSpacing: '.6px',
              marginBottom: 8,
            }}>
              Suggested Questions
            </div>

            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 7,
            }}>
              {QUICK.map(question => (
                <button
                  key={question}
                  onClick={() => send(question)}
                  disabled={loading}
                  className="pill"
                  style={{ fontSize: 12 }}
                >
                  {question}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right-side panel */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}>

          {/* Language selection */}
          <div
            className="card-navy"
            style={{
              borderRadius: 16,
              padding: 20,
            }}
          >
            <div style={{
              fontWeight: 700,
              fontSize: 13,
              marginBottom: 12,
              color: 'var(--gold)',
              textTransform: 'uppercase',
              letterSpacing: '.6px',
            }}>
              Language
            </div>

            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}>
              {Object.keys(LANG_VOICES).map(language => (
                <button
                  key={language}
                  onClick={() => {
                    stopSpeaking();
                    setSelLang(language);
                  }}
                  aria-pressed={selLang === language}
                  style={{
                    padding: '9px 14px',
                    borderRadius: 9,
                    fontFamily: 'inherit',
                    cursor: 'pointer',
                    border: `1.5px solid ${
                      selLang === language
                        ? 'var(--gold)'
                        : 'rgba(255,255,255,.1)'
                    }`,
                    background:
                      selLang === language
                        ? 'var(--gold)'
                        : 'rgba(255,255,255,.05)',
                    color:
                      selLang === language
                        ? 'var(--navy)'
                        : 'rgba(245,240,232,.85)',
                    fontSize: 13,
                    fontWeight:
                      selLang === language ? 700 : 400,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span>{language}</span>
                  {selLang === language && <span>✓</span>}
                </button>
              ))}
            </div>
          </div>

          {/* Audio playback */}
          <div
            className="card"
            style={{ padding: 20 }}
          >
            <div style={{
              fontWeight: 700,
              fontSize: 13,
              marginBottom: 8,
              color: 'var(--navy)',
              textTransform: 'uppercase',
              letterSpacing: '.6px',
            }}>
              Audio Answer
            </div>

            <p style={{
              fontSize: 12,
              color: 'var(--muted)',
              lineHeight: 1.5,
              marginBottom: 14,
              fontWeight: 300,
            }}>
              Listen to the latest OvaBot answer.
            </p>

            <button
              onClick={playAudio}
              disabled={
                playing ||
                !messages.some(m => m.who === 'bot')
              }
              className="btn btn-gold"
              style={{
                width: '100%',
                justifyContent: 'center',
                opacity: playing ? 0.7 : 1,
              }}
            >
              {audioLoading
                ? 'Preparing audio...'
                : playing
                ? 'Speaking...'
                : 'Play Latest Answer'}
            </button>

            {playing && (
              <button
                onClick={stopSpeaking}
                className="btn btn-outline"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  marginTop: 8,
                  fontSize: 12,
                }}
              >
                Stop Audio
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function headerButton(active) {
  return {
    width: 36,
    height: 36,
    borderRadius: '50%',
    border: 'none',
    cursor: 'pointer',
    fontSize: 15,
    background: active
      ? 'var(--gold)'
      : 'rgba(255,255,255,.1)',
    color: active
      ? 'var(--navy)'
      : 'var(--cream)',
  };
}

export default Chatbot;