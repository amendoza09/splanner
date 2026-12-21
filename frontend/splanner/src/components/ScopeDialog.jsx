const LABELS = { one: "This event", following: "This and following events", all: "All events" };

// Asks which dates of a repeating event a change applies to.
const ScopeDialog = ({ title, message, scopes, danger, busy, onCancel, onChoose }) => (
  <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[60]">
    <div role="alertdialog" aria-modal="true" className="bg-white rounded-2xl p-5 w-full max-w-sm flex flex-col gap-4 shadow-xl">
      <div className="flex flex-col gap-1">
        <h3 className="font-bold text-base break-words">{title}</h3>
        <p className="text-sm text-gray-500">{message}</p>
      </div>
      <div className="flex flex-col gap-2">
        {scopes.map((scope) => (
          <button
            key={scope}
            onClick={() => onChoose(scope)}
            disabled={busy}
            className={`py-3 rounded-xl text-sm font-semibold disabled:opacity-50 ${danger ? 'bg-red-50 text-red-500' : 'bg-[var(--green)]'}`}
          >
            {LABELS[scope]}
          </button>
        ))}
        <button
          onClick={onCancel}
          disabled={busy}
          className="py-3 rounded-xl bg-gray-100 text-sm font-medium disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </div>
  </div>
);

export default ScopeDialog;
