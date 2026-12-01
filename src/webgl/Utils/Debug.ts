import type GUI from 'three/addons/libs/lil-gui.module.min.js'
import type Stats from 'three/addons/libs/stats.module.js'

import Gl from '../Gl'

export default class Debug {
  gl: Gl
  gui!: GUI
  stats!: Stats
  ready: Promise<void>

  constructor() {
    this.gl = new Gl()

    console.log('[WebGL] [  G P U  ] -', `Tier ${this.gl.performance.tier?.tier} (${this.gl.performance.tier?.type})`, this.gl.performance.tier?.gpu ?? 'unknown GPU', this.gl.performance.tier)

    this.ready = this.setPanels()
  }

  async setPanels() {
    /*
      GUI
    */
    const guiModule = await import('three/addons/libs/lil-gui.module.min.js')

    this.gui = new guiModule.GUI({ title: 'Debug' })

    /*
      Stats
    */
    const statsModule = await import('three/addons/libs/stats.module.js')

    this.stats = new statsModule.default()

    document.body.appendChild(this.stats.dom)

    /*
      Export
    */
    this.gui.add({ exportChanges: () => this.exportChanges() }, 'exportChanges').name('Export changes')
  }

  /*
    Export
  */
  getMarkdown(_folder: GUI, _path: string[], _changes: string[], _depth: number) {
    let markdown = ''

    for (const child of _folder.children) {
      if ('_title' in child) {
        const folder = this.getMarkdown(child, [..._path, child._title], _changes, _depth + 1)

        if (folder) markdown += `\n${'#'.repeat(Math.min(_depth, 6))} ${child._title}\n\n${folder}`

        continue
      }

      const value = child.getValue()

      if (typeof value === 'function') continue

      const current = JSON.stringify(value)
      const initial = JSON.stringify(child.initialValue)

      if (current === initial) {
        markdown += `- ${child._name}: \`${current}\`\n`
      } else {
        markdown += `- **${child._name}: \`${current}\`** (was \`${initial}\`)\n`
        _changes.push(`- ${[..._path, child._name].join(' / ')}: \`${initial}\` → **\`${current}\`**`)
      }
    }

    return markdown
  }

  exportChanges() {
    const changes: string[] = []
    const settings = this.getMarkdown(this.gui, [], changes, 3)

    const markdown = `# Debug settings\n\n## Changes\n\n${changes.length ? changes.join('\n') : 'No changes.'}\n\n## Settings\n${settings}`

    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown' }))
    link.download = 'debug-changes.md'
    link.click()
    URL.revokeObjectURL(link.href)
  }
}
