import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FiDelete } from "react-icons/fi";
import { MdKeyboardHide } from "react-icons/md";
import { keyboardOnAnyTap } from "../platform";

const LETTERS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
const SYMBOLS = ["1234567890", "-/:;()$&@\"", "#%*+=_'!?", "[]{}<>~"];

const REPEAT_DELAY_MS = 400;
const REPEAT_INTERVAL_MS = 70;
const FOCUS_CHECK_MS = 250;

const TEXT_TYPES = ["text", "search", "url", "tel", "email", "password", "number"];
const DATE_TYPES = ["date", "datetime-local", "time"];

const isTextField = (el) =>
  (el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement && TEXT_TYPES.includes(el.type))) &&
  !el.disabled && !el.readOnly;

const isDateField = (el) => el instanceof HTMLInputElement && DATE_TYPES.includes(el.type);

const Key = ({ grow = 1, active, className = "", ...props }) => (
  <button
    type="button"
    tabIndex={-1}
    className={`h-11 rounded-lg text-lg flex items-center justify-center select-none shadow-sm active:bg-gray-400 ${
      active ? "bg-gray-700 text-white" : "bg-white text-gray-900"
    } ${className}`}
    style={{ flex: `${grow} 1 0`, minWidth: 0 }}
    {...props}
  />
);

const OnScreenKeyboard = () => {
  const [field, setField] = useState(null);
  const [shift, setShift] = useState(false);
  const [symbols, setSymbols] = useState(false);
  const panelRef = useRef(null);
  const repeatTimer = useRef(null);

  useEffect(() => {
    let wanted = keyboardOnAnyTap;

    const open = (el) => {
      setField(el);
      setSymbols(false);
      setShift(!el.value && el.autocapitalize !== "none");
    };
    const onPointerDown = (e) => { if (e.pointerType === "touch") wanted = true; };
    const onFocusIn = (e) => { if (wanted && isTextField(e.target)) open(e.target); };
    const onClick = (e) => {
      if (!wanted) return;
      if (isDateField(e.target)) {
        try { e.target.showPicker(); } catch { /* already open */ }
      } else if (isTextField(e.target)) {
        // Reopens it when the field kept focus after the keyboard was closed.
        setField((current) => { if (current !== e.target) open(e.target); return e.target; });
      }
    };
    // Someone is using a real keyboard, so stay out of the way until a touch.
    const onKeyDown = (e) => {
      if (!e.isTrusted) return;
      wanted = false;
      setField(null);
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, []);

  // Closes shortly after the field loses focus or leaves the page. Closing at
  // once would move the layout mid-tap, and the tap on "Create" would miss.
  useEffect(() => {
    if (!field) return;
    let pressed = false;
    const down = () => { pressed = true; };
    const up = () => { pressed = false; };
    const timer = setInterval(() => {
      if (!pressed && document.activeElement !== field) setField(null);
    }, FOCUS_CHECK_MS);
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", up, true);
    return () => {
      clearInterval(timer);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", up, true);
    };
  }, [field]);

  // index.css uses these to fit the screens and sheets above the keyboard.
  useLayoutEffect(() => {
    if (!field) return;
    const root = document.documentElement;
    root.style.setProperty("--keyboard-height", `${panelRef.current.offsetHeight}px`);
    root.classList.add("keyboard-open");
    field.scrollIntoView({ block: "center" });
    return () => {
      root.classList.remove("keyboard-open");
      root.style.removeProperty("--keyboard-height");
    };
  }, [field]);

  const stopRepeat = () => clearTimeout(repeatTimer.current);
  useEffect(() => stopRepeat, [field]);

  if (!field) return null;

  // execCommand edits like real typing: it respects the cursor, the selection
  // and maxLength, and it fires the input events React listens for.
  const type = (text) => {
    document.execCommand("insertText", false, text);
    setShift(false);
  };

  const backspace = () => document.execCommand("delete");
  const startBackspace = () => {
    backspace();
    const repeat = () => {
      backspace();
      repeatTimer.current = setTimeout(repeat, REPEAT_INTERVAL_MS);
    };
    stopRepeat();
    repeatTimer.current = setTimeout(repeat, REPEAT_DELAY_MS);
  };

  const enter = () => {
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    if (field.form) field.form.requestSubmit();
    else field.blur();
  };

  const upper = shift || field.autocapitalize === "characters";
  const rows = (symbols ? SYMBOLS : LETTERS).map((row) => [...(upper ? row.toUpperCase() : row)]);
  const charKey = (char) => <Key key={char} onPointerDown={() => type(char)}>{char}</Key>;

  // Letters act on press, so fast two-thumb typing isn't lost. Enter and hide
  // act on click, because closing on press would tap whatever is underneath.
  return (
    <div
      ref={panelRef}
      role="group"
      aria-label="On-screen keyboard"
      className="fixed bottom-0 inset-x-0 z-[70] bg-gray-200 border-t border-gray-300 p-1.5 flex flex-col gap-1.5"
      style={{ touchAction: "none" }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="flex gap-1.5">{rows[0].map(charKey)}</div>
      <div className="flex gap-1.5">{rows[1].map(charKey)}</div>
      <div className="flex gap-1.5 px-[4%]">{rows[2].map(charKey)}</div>
      <div className="flex gap-1.5">
        <Key grow={1.5} active={upper && !symbols} aria-label="Shift" disabled={symbols} onPointerDown={() => setShift(!shift)}>⇧</Key>
        {rows[3].map(charKey)}
        <Key
          grow={1.5}
          aria-label="Backspace"
          onPointerDown={startBackspace}
          onPointerUp={stopRepeat}
          onPointerCancel={stopRepeat}
          onPointerLeave={stopRepeat}
        >
          <FiDelete />
        </Key>
      </div>
      <div className="flex gap-1.5">
        <Key grow={1.5} aria-label={symbols ? "Letters" : "Symbols"} onPointerDown={() => setSymbols(!symbols)}>
          {symbols ? "abc" : "#+="}
        </Key>
        {charKey(",")}
        <Key grow={5} aria-label="Space" onPointerDown={() => type(" ")} />
        {charKey(".")}
        <Key grow={1.5} className="text-base" onClick={enter}>Enter</Key>
        <Key aria-label="Hide keyboard" onClick={() => { field.blur(); setField(null); }}><MdKeyboardHide /></Key>
      </div>
    </div>
  );
};

export default OnScreenKeyboard;
