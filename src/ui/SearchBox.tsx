import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Building } from '../city/layout.ts'
import { formatBytes } from '../format.ts'
import { parseRepoUrl, type RepoRef } from '../github/parseRepoUrl.ts'
import type { FileSearch } from '../search.ts'
import { secretReply, START_TO_SEE, type SecretEffect } from '../secrets.ts'

type SearchBoxProps = {
  search: FileSearch
  buildings: Building[]
  /** Called with the chosen building's index. */
  onPick: (index: number) => void
  /** Called when a link to a GitHub repo was pasted here and chosen. */
  onRepo: (ref: RepoRef) => void
  /** Called when a secret word that sets something off is typed (see secrets.ts). */
  onSecret: (effect: SecretEffect) => void
  /** The animation is off, so fireworks cannot show. */
  still: boolean
}

/** Find a file by name and fly to it. Press "/" anywhere to start typing. */
export function SearchBox({ search, buildings, onPick, onRepo, onSecret, still }: SearchBoxProps) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  // A link to a repo is not a file name. People paste it here because this is the box they see first, so it works here too.
  const repo = useMemo(() => (/github\.com[/:]/i.test(query) ? parseRepoUrl(query) : null), [query])
  const results = useMemo(() => (repo ? [] : search(query, 40)), [search, query, repo])
  // A few words are answered by the city itself.
  const secret = useMemo(() => secretReply(query), [query])
  const reply = secret && (secret.effect === 'fireworks' && still ? `${secret.text} ${START_TO_SEE}` : secret.text)
  const showList = open && query.trim() !== ''

  // "/" focuses the box, unless the user is already typing somewhere.
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      event.preventDefault()
      inputRef.current?.focus()
      inputRef.current?.select()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Keep the highlighted result in view while using the arrow keys.
  useEffect(() => {
    listRef.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  function pick(index: number) {
    onPick(index)
    setOpen(false)
  }

  function pickRepo(ref: RepoRef) {
    onRepo(ref)
    setQuery('')
    setOpen(false)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActive((current) => Math.min(current + 1, Math.max(results.length - 1, 0)))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((current) => Math.max(current - 1, 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (showList && repo) pickRepo(repo)
      else if (showList && results[active] !== undefined) pick(results[active])
    } else if (event.key === 'Escape') {
      // Keep this Escape from also closing the details panel.
      event.stopPropagation()
      if (showList) setOpen(false)
      else inputRef.current?.blur()
    }
  }

  return (
    <div
      className="search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label="Find a file"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls="search-results"
        aria-activedescendant={showList && (repo || results.length > 0) ? `search-result-${active}` : undefined}
        placeholder="Find a file…  ( / )"
        value={query}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
          setOpen(true)
          // A secret word that sets something off does so once, as its last letter is typed.
          const found = secretReply(event.target.value)
          if (found?.effect && found !== secret) onSecret(found.effect)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {/* A screen reader does not read a line that appears in the list, so it hears the reply from here. */}
      <p className="visually-hidden" role="status">
        {showList && reply}
      </p>
      {showList && (
        <ul id="search-results" className="panel popover search-results" role="listbox" aria-label="Search results" ref={listRef}>
          {secret && (
            <li className="search-secret" role="option" aria-disabled="true" aria-selected="false">
              {reply}
            </li>
          )}
          {repo && (
            <li id="search-result-0" className="active" role="option" aria-selected="true" onMouseDown={(event) => event.preventDefault()} onClick={() => pickRepo(repo)}>
              <span className="search-text">
                <span className="search-name">
                  Show the city of {repo.owner}/{repo.repo}
                </span>
              </span>
            </li>
          )}
          {results.length === 0 && !secret && !repo && (
            <li className="search-empty" role="option" aria-disabled="true" aria-selected="false">
              The app cannot find “{query.trim()}”.
            </li>
          )}
          {results.map((buildingIndex, position) => {
            const building = buildings[buildingIndex]
            return (
              <li
                key={building.path}
                id={`search-result-${position}`}
                role="option"
                aria-selected={position === active}
                className={position === active ? 'active' : undefined}
                // Keep focus in the text box, so the click is not lost to a blur.
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(position)}
                onClick={() => pick(buildingIndex)}
              >
                <span className="swatch" style={{ background: building.language.color }} />
                <span className="search-text">
                  <span className="search-name">{building.name}</span>
                  {/* The line runs from right to left so that it is cut at the start (see index.css). `bdi` keeps the path itself in order: ".github", not "github.". */}
                  {building.dir && (
                    <span className="search-dir">
                      <bdi dir="ltr">{building.dir}</bdi>
                    </span>
                  )}
                </span>
                <span className="search-size">{formatBytes(building.sizeBytes)}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
