import { useEffect, useRef, useState } from 'react';
import { Bot, Send } from 'lucide-react';
import Markdown from 'react-markdown';
import { Link } from 'react-router-dom';
import { money } from '../../data/catalog';
import { useAuth } from '../auth/store';
import { orderDate } from '../customer/orders';
import { sendMessage, SupportError, type Exchange } from './supportService';
import './support.css';

const prompts = [
  'Check part compatibility',
  'Find brake pads',
  'Check battery prices',
  'Track my order',
];
const allowedElements = [
  'p',
  'strong',
  'em',
  'ul',
  'ol',
  'li',
  'code',
  'pre',
  'br',
  'blockquote',
];

function Reply({ reply, products, orders, loginRequired }: Exchange) {
  return (
    <div className="message assistant" dir="auto">
      <small>Motorix AI</small>
      <Markdown skipHtml allowedElements={allowedElements} unwrapDisallowed>
        {reply}
      </Markdown>
      {loginRequired && (
        <Link className="chat-part" to="/login">
          <strong>Log in ↗</strong>
        </Link>
      )}
      {orders?.map((order) => (
        <Link
          key={order.order_number}
          className="chat-part"
          to="/account#my-orders"
        >
          <strong>{order.order_number} ↗</strong>
          <span>{orderDate(order.created_at)}</span>
          {order.items.slice(0, 2).map((item, i) => (
            <span key={i}>
              {item.quantity} × {item.name}
            </span>
          ))}
          {order.items.length > 2 && (
            <span>+ {order.items.length - 2} more</span>
          )}
          <div>
            <b>
              {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
            </b>
            <span>{money(order.total_lkr)}</span>
          </div>
        </Link>
      ))}
      {products?.map((product) => (
        <Link
          className="chat-part"
          to={'/products/' + product.id}
          key={product.id}
        >
          <strong>{product.name} ↗</strong>
          <span>{product.sku}</span>
          {product.fitment && <span>{product.fitment}</span>}
          <div>
            <b>{money(product.price_lkr)}</b>
            <span>
              {product.stock ? product.stock + ' in stock' : 'Out of stock'}
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}

export default function SupportPanel() {
  const user = useAuth((s) => s.user);
  return <Conversation key={user?.id ?? 'guest'} />;
}

function Conversation() {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const busy = !!pending && !error;
  useEffect(
    () => () => {
      active.current?.abort();
    },
    [],
  );
  useEffect(() => {
    const box = log.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [exchanges, pending, error]);

  async function send(text: string, fromInput = false) {
    const message = text.trim();
    if (!message || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(message);
    setError('');
    if (fromInput) setInput('');
    try {
      const exchange = await sendMessage(message, exchanges, controller.signal);
      if (controller.signal.aborted) return;
      setExchanges((current) => [...current, exchange]);
      setPending('');
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof SupportError ? e.message : 'Please try again.');
    } finally {
      active.current = null;
    }
  }
  return (
    <>
      <div className="support-title">
        <Bot size={30} />
        <div>
          <h2>Motorix AI</h2>
          <small>Powered by Gemini</small>
        </div>
      </div>
      <div
        ref={log}
        className="chat-log"
        role="log"
        aria-label="Chat messages"
        aria-live="polite"
      >
        <div className="message assistant">
          Welcome to Motorix! I can check prices, stock, vehicle fitment and
          order status.
        </div>
        {exchanges.map((exchange, i) => (
          <div className="chat-turn" key={i}>
            <div className="message user" dir="auto">
              {exchange.message}
            </div>
            <Reply {...exchange} />
          </div>
        ))}
        {pending && (
          <div className="message user" dir="auto">
            {pending}
          </div>
        )}
        {busy && (
          <div className="message assistant chat-typing" role="status">
            Motorix AI is typing
            <span aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        )}
        {error && (
          <div className="message assistant" role="alert">
            {error}
            <button
              className="text-button chat-retry"
              onClick={() => void send(pending)}
            >
              Retry
            </button>
          </div>
        )}
      </div>
      <div className="quick-prompts">
        {prompts.map((q) => (
          <button key={q} disabled={busy} onClick={() => void send(q)}>
            {q}
          </button>
        ))}
      </div>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input, true);
        }}
      >
        <input
          aria-label="Support message"
          placeholder="Ask about your vehicle…"
          value={input}
          maxLength={2000}
          onChange={(e) => setInput(e.target.value)}
        />
        <button
          className="button primary compact"
          aria-label="Send message"
          disabled={busy || !input.trim()}
        >
          <Send size={18} />
        </button>
      </form>
    </>
  );
}
