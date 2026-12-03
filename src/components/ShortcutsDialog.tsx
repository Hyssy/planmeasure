/** The keyboard shortcuts list ("?" or right-click → Keyboard shortcuts). */
import { SHORTCUT_GROUPS, useShortcutsHelp } from '../shortcuts'

export default function ShortcutsDialog() {
  const open = useShortcutsHelp((s) => s.open)
  const setOpen = useShortcutsHelp((s) => s.setOpen)
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onPointerDown={() => setOpen(false)}>
      <div
        role="dialog"
        aria-labelledby="shortcuts-title"
        data-testid="shortcuts-dialog"
        className="max-h-[85vh] w-[40rem] overflow-y-auto border border-neutral-300 bg-white p-4 text-sm text-neutral-800"
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="shortcuts-title" className="section-label">
            Keyboard shortcuts
          </h2>
          <button autoFocus onClick={() => setOpen(false)} className="rounded px-2 py-0.5 hover:bg-neutral-100">
            Close
          </button>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-4">
          {SHORTCUT_GROUPS.map((g) => (
            <section key={g.title}>
              <h3 className="mb-1 text-xs font-bold text-neutral-500">{g.title}</h3>
              <table className="w-full text-[13px]">
                <tbody>
                  {g.rows.map(([k, what]) => (
                    <tr key={k + what} className="border-t border-neutral-200 align-top">
                      <td className="py-1 pr-3 font-bold whitespace-nowrap">{k}</td>
                      <td className="py-1 text-neutral-700">{what}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
        <p className="mt-3 text-xs text-neutral-500">On a Mac, use Cmd instead of Ctrl.</p>
      </div>
    </div>
  )
}
