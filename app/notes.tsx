import { CalendarDays, ChevronDown, UserRound } from 'lucide-react'
import type { Result } from '../lib/meeting'

export default function Notes({ result }: { result: Result }) {
  return (
    <article>
      <h3>Резюме встречи {result.demo && <small>Демо</small>}</h3>
      <p>{result.summary}</p>
      <h3>
        Задачи <small>{result.tasks.length}</small>
      </h3>
      {result.tasks.length === 0 ? (
        <p>На встрече задачи не обсуждали.</p>
      ) : (
        result.tasks.map((t, i) => (
          <details key={i}>
            <summary title="Показать цитату">
              <span className="number">{String(i + 1).padStart(2, '0')}</span>
              <span className="task">
                {t.title}
                {(t.owner || t.deadline) && (
                  <span className="meta">
                    {t.owner && (
                      <span>
                        <UserRound />
                        {t.owner}
                      </span>
                    )}
                    {t.deadline && (
                      <span>
                        <CalendarDays />
                        {t.deadline}
                      </span>
                    )}
                  </span>
                )}
              </span>
              <ChevronDown />
            </summary>
            <blockquote>{t.quote}</blockquote>
          </details>
        ))
      )}
    </article>
  )
}
