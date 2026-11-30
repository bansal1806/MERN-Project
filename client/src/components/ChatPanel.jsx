import { useCallback, useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import { api } from '../services/api';
import { joinThread } from '../services/socket';
import { useAuth } from '../hooks/useAuth';
import { useResource } from '../hooks/useResource';
import { useSocketEvent } from '../hooks/useSocketEvent';
import { ErrorBanner } from './Feedback';
import Modal from './ui/Modal';

export default function ChatPanel({ threadId, title, onClose }) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [sendError, setSendError] = useState(null);
  const bottomRef = useRef(null);

  const load = useCallback(() => api.get(`/threads/${threadId}/messages`), [threadId]);
  const { data: messages, error, setData } = useResource(load, []);

  useEffect(() => {
    joinThread(threadId);
  }, [threadId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const onMessage = useCallback(
    (message) => {
      if (message.threadId !== threadId) return;
      setData((current) => (current.some((m) => m.id === message.id) ? current : [...current, message]));
    },
    [threadId, setData],
  );
  useSocketEvent('message:new', onMessage);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSendError(null);
    try {
      const message = await api.post(`/threads/${threadId}/messages`, {
        body: text,
      });
      onMessage(message);
      setText('');
    } catch (err) {
      setSendError(err);
    }
  };

  return (
    <Modal title={title} onClose={onClose} className="chat-panel">
      <div className="chat-header">
        <h3>{title}</h3>
        <button type="button" onClick={onClose} className="icon-button" aria-label="Close chat">
          <X size={18} />
        </button>
      </div>
      <ErrorBanner error={error || sendError} />
      <div className="chat-messages">
        {messages.length === 0 && <p className="muted">No messages yet. Say hello!</p>}
        {messages.map((m) => (
          <div key={m.id} className={`chat-bubble ${m.senderId === user?.id ? 'mine' : ''}`}>
            <span>{m.body}</span>
            {m.masked && <small>Contact details are hidden until the booking is confirmed.</small>}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
      <form onSubmit={send} className="chat-form">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Message"
          placeholder="Type a message"
          maxLength={2000}
        />
        <button type="submit" className="btn-primary" aria-label="Send">
          <Send size={15} />
        </button>
      </form>
    </Modal>
  );
}
