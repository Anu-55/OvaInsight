
import React, { useState, useRef, useEffect } from 'react';

const API_URL = 'http://127.0.0.1:8000/chat';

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
    },
  ]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [listening, setListening] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [selLang, setSelLang] = useState('English');

  const bottomRef = useRef(null);
  const recogRef = useRef(null);
  const requestRef = useRef(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // Read the exact text passed to this function.
  const speak = (text, lang = selLang) => {
    if (!text || !('speechSynthesis' in window)) {
      alert('Audio playback is not supported in this browser.');
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    const config = LANG_VOICES[lang] || LANG_VOICES.English;

    utterance.lang = config.lang;
    utterance.rate = 0.9;
    utterance.pitch = 1;

    utterance.onstart = () => setPlaying(true);
    utterance.onend = () => setPlaying(false);
    utterance.onerror = () => setPlaying(false);

    const voices = window.speechSynthesis.getVoices();

    const selectedVoice =
      voices.find(voice => voice.lang.toLowerCase() === config.lang.toLowerCase()) ||
      voices.find(voice =>
        voice.lang.toLowerCase().startsWith(config.lang.split('-')[0].toLowerCase())
      );

    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
  };

  // Send the question to the FastAPI + Gemini backend.
  const send = async (text) => {
    const question = (typeof text === 'string' ? text : input).trim();

    if (!question || requestRef.current) return;

    requestRef.current = true;
    setLoading(true);
    setInput('');

    setMessages(previous => [
      ...previous,
      { who: 'user', text: question },
    ]);

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          question,
          language: selLang,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || 'Unable to get an answer from OvaBot.'
        );
      }

      const answer = data.answer;

      if (!answer || !answer.trim()) {
        throw new Error('OvaBot returned an empty answer.');
      }

      setMessages(previous => [
        ...previous,
        { who: 'bot', text: answer },
      ]);

      // If the speaker is enabled, read the same answer shown on screen.
      if (speaker) {
        speak(answer, selLang);
      }
    } catch (error) {
      setMessages(previous => [
        ...previous,
        {
          who: 'bot',
          text: `Sorry, I couldn't answer right now. ${error.message} Please check that your backend is running.`,
        },
      ]);
    } finally {
      requestRef.current = false;
      setLoading(false);
    }
  };

  // Start voice input in the selected language.
  const toggleListen = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert('Voice input requires a supported browser such as Chrome.');
      return;
    }

    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = LANG_VOICES[selLang]?.lang || 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = event => {
      setInput(event.results[0][0].transcript);
      setListening(false);
    };

    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recogRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  // Play the most recent bot answer, not a separate summary.
  const playAudio = () => {
    const latestAnswer = [...messages]
      .reverse()
      .find(message => message.who === 'bot');

    if (latestAnswer) {
      speak(latestAnswer.text, selLang);
    }
  };

  return (
    <div className="page">
      <div style={{ marginBottom: 24 }}>
        <div className="overline" style={{ marginBottom: 8 }}>
          AI-Powered
        </div>

        <h1 style={{ fontSize: 36, marginBottom: 6 }}>
          Health Assistant
        </h1>

        <p style={{ color: 'var(--muted)', fontSize: 14, fontWeight: 300 }}>
          Ask any question about PCOS in your preferred language
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 250px',
          gap: 20,
          alignItems: 'start',
        }}
      >
        {/* Chat window */}
        <div>
          <div
            style={{
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: 20,
              display: 'flex',
              flexDirection: 'column',
              height: 560,
              boxShadow: 'var(--shadow)',
            }}
          >
            {/* Header */}
            <div
              style={{
                background: 'var(--navy)',
                padding: '15px 20px',
                borderRadius: '20px 20px 0 0',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div
                style={{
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
                }}
              >
                O
              </div>

              <div>
                <div
                  style={{
                    color: 'var(--cream)',
                    fontWeight: 700,
                    fontSize: 15,
                    fontFamily: "'Cormorant Garamond', serif",
                  }}
                >
                  OvaBot
                </div>

                <div
                  style={{
                    color: 'rgba(245,240,232,.7)',
                    fontSize: 11,
                  }}
                >
                  {loading
                    ? 'Thinking...'
                    : playing
                    ? 'Speaking...'
                    : listening
                    ? 'Listening...'
                    : 'Health Assistant · Ready'}
                </div>
              </div>

              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button
                  onClick={toggleListen}
                  aria-label="Voice input"
                  title="Ask using your voice"
                  style={headerButton(listening)}
                >
                  🎤
                </button>

                <button
                  onClick={() => setSpeaker(value => !value)}
                  aria-label="Toggle automatic audio"
                  title="Toggle automatic audio replies"
                  style={headerButton(speaker)}
                >
                  🔊
                </button>

                {playing && (
                  <button
                    onClick={stopSpeaking}
                    aria-label="Stop audio"
                    title="Stop audio"
                    style={headerButton(false)}
                  >
                    ⏹
                  </button>
                )}
              </div>
            </div>

            {/* Chat messages */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              {messages.map((message, index) => (
                <div
                  key={index}
                  style={{
                    alignSelf:
                      message.who === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: '85%',
                    padding: '12px 16px',
                    fontSize: 13,
                    lineHeight: 1.7,
                    borderRadius:
                      message.who === 'user'
                        ? '16px 16px 4px 16px'
                        : '16px 16px 16px 4px',
                    background:
                      message.who === 'user' ? 'var(--navy)' : 'var(--cream)',
                    color:
                      message.who === 'user' ? 'var(--cream)' : 'var(--text)',
                    boxShadow: '0 2px 8px rgba(0,0,0,.06)',
                    fontWeight: 300,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                  }}
                >
                  <div>{message.text}</div>

                  {message.who === 'bot' && (
                    <button
                      onClick={() => speak(message.text, selLang)}
                      title="Read this exact answer aloud"
                      aria-label="Read this answer aloud"
                      style={{
                        marginTop: 8,
                        padding: '5px 9px',
                        borderRadius: 14,
                        border: '1px solid var(--border)',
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
                <div
                  style={{
                    alignSelf: 'flex-start',
                    padding: '12px 16px',
                    borderRadius: 12,
                    background: 'var(--cream)',
                    fontSize: 13,
                    color: 'var(--muted)',
                  }}
                >
                  OvaBot is preparing your answer...
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Message input */}
            <div
              style={{
                padding: '14px 16px',
                borderTop: '1px solid var(--border)',
                display: 'flex',
                gap: 8,
              }}
            >
              <input
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: '11px 16px',
                  border: '1.5px solid var(--border)',
                  borderRadius: 25,
                  fontSize: 13,
                  fontFamily: 'inherit',
                  outline: 'none',
                  background: 'var(--cream)',
                }}
                placeholder={
                  listening ? 'Listening...' : 'Ask anything about PCOS...'
                }
                value={input}
                onChange={event => setInput(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey) {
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
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: 'var(--muted)',
                textTransform: 'uppercase',
                letterSpacing: '.6px',
                marginBottom: 8,
              }}
            >
              Suggested Questions
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Language selection */}
          <div
            className="card-navy"
            style={{ borderRadius: 16, padding: 20 }}
          >
            <div
              style={{
                fontWeight: 700,
                fontSize: 13,
                marginBottom: 12,
                color: 'var(--gold)',
                textTransform: 'uppercase',
                letterSpacing: '.6px',
              }}
            >
              Language
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {Object.keys(LANG_VOICES).map(language => (
                <button
                  key={language}
                  onClick={() => setSelLang(language)}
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
                    fontWeight: selLang === language ? 700 : 400,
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
          <div className="card" style={{ padding: 20 }}>
            <div
              style={{
                fontWeight: 700,
                fontSize: 13,
                marginBottom: 8,
                color: 'var(--navy)',
                textTransform: 'uppercase',
                letterSpacing: '.6px',
              }}
            >
              Audio Answer
            </div>

            <p
              style={{
                fontSize: 12,
                color: 'var(--muted)',
                lineHeight: 1.5,
                marginBottom: 14,
                fontWeight: 300,
              }}
            >
              Listen to the latest OvaBot answer in your selected language.
            </p>

            <button
              onClick={playAudio}
              disabled={playing || !messages.some(m => m.who === 'bot')}
              className="btn btn-gold"
              style={{
                width: '100%',
                justifyContent: 'center',
                opacity: playing ? 0.7 : 1,
              }}
            >
              {playing ? 'Speaking...' : `Play Latest Answer`}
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
    background: active ? 'var(--gold)' : 'rgba(255,255,255,.1)',
    color: active ? 'var(--navy)' : 'var(--cream)',
  };
}

export default Chatbot;
