// Turns the project records into small passages, each about one topic and each naming its project.
export function chunkProjects({ projects, metrics }) {
  const fill = s => String(s).replace(/\{(\w+)\}/g, (whole, key) => metrics[key] ?? whole)
  const chunks = projects.flatMap(p => {
    const proof = p.proof.map(x => `${(x.key ? metrics[x.key] : x.n)?.toLocaleString('en-US')} ${fill(x.t)}`)
    const make = (section, text) => ({ id: `${p.slug}#${section}`, project: p.name, text: `${p.name} (${section}): ${text}` })
    return [
      make('overview', `${p.desc} Status: ${p.status}.${p.link ? ` Link: ${p.link}` : ''}`),
      make('results', `${proof.join('; ')}.`),
      make('technology', `Built with ${p.stack}.`),
      make('features', p.features.join('. ') + '.'),
      make('how it works', p.flow.map(([kind, step]) => (kind === 'person' ? `(done by a person) ${step}` : step)).join(' -> '))
    ]
  })
  // Counting and listing questions need one passage that sees every project.
  chunks.push({
    id: 'portfolio#list', project: 'Portfolio',
    text: `Portfolio (list): there are ${projects.length} projects: ${projects.map(p => `${p.name} [${p.status}]`).join('; ')}.`
  })
  return chunks
}
