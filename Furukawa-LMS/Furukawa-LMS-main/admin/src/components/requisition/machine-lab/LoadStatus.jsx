/** Shown in place of content that is still loading or could not be loaded. */
export default function LoadStatus({ error, onRetry }) {
    if (!error) return <p role="status" className="py-6 text-sm text-slate-600">Loading...</p>;
    return (
        <div role="alert" className="py-6 text-sm text-red-700">
            <p>{error.message || 'Could not load.'}</p>
            <button
                type="button"
                onClick={onRetry}
                className="mt-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
            >
                Try again
            </button>
        </div>
    );
}
