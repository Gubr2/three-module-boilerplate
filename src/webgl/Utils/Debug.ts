import Gl from '../Gl'

export default class Debug {
  gl: Gl
  inspector: any
  ready: Promise<void>

  constructor() {
    this.gl = new Gl()

    console.log('[WebGPU] [  G P U  ] -', `Tier ${this.gl.performance.tier?.tier} (${this.gl.performance.tier?.type})`, this.gl.performance.tier?.gpu ?? 'unknown GPU', this.gl.performance.tier)

    /*
      Inspector
    */
    this.ready = this.setInspector()
  }

  async setInspector() {
    const inspectorModule = await import('three/addons/inspector/Inspector.js')

    this.inspector = new inspectorModule.Inspector()
    this.gl.renderer.instance.inspector = this.inspector

    document.body.appendChild(this.inspector.domElement)

    this.setExport()
  }

  /*
    Export
  */
  setExport() {
    const exportGroup = this.inspector.createParameters('Export')
    const groupPrototype = Object.getPrototypeOf(exportGroup)
    const registerParameter = groupPrototype._registerParameter

    groupPrototype._registerParameter = function (_object: any, _property: string, _editor: any, _subItem: any) {
      _subItem.userData.parameter = { object: _object, property: _property, initial: JSON.stringify(_object[_property]) }
      registerParameter.call(this, _object, _property, _editor, _subItem)
    }

    exportGroup.add({ exportChanges: () => this.exportChanges() }, 'exportChanges').name('Export changes')
    this.inspector.parameters.paramList.add(exportGroup.paramList.children[0])
    this.inspector.parameters.paramList.remove(exportGroup.paramList)
    this.inspector.parameters.groups.splice(this.inspector.parameters.groups.indexOf(exportGroup), 1)
  }

  getMarkdown(_item: any, _path: string[], _changes: string[], _depth: number) {
    let markdown = ''

    for (const child of _item.children) {
      const label = child.itemRow.children[0].textContent.trim()

      if (child.userData.parameter) {
        const value = child.userData.parameter.object[child.userData.parameter.property]
        if (typeof value === 'function') continue

        const current = JSON.stringify(value)

        if (current === child.userData.parameter.initial) {
          markdown += `- ${label}: \`${current}\`\n`
        } else {
          markdown += `- **${label}: \`${current}\`** (was \`${child.userData.parameter.initial}\`)\n`
          _changes.push(`- ${[..._path, label].join(' / ')}: \`${child.userData.parameter.initial}\` → **\`${current}\`**`)
        }
      } else {
        const folder = this.getMarkdown(child, [..._path, label], _changes, _depth + 1)
        if (folder) markdown += `\n${'#'.repeat(Math.min(_depth, 6))} ${label}\n\n${folder}`
      }
    }

    return markdown
  }

  exportChanges() {
    const changes: string[] = []
    let settings = ''

    for (const group of this.inspector.parameters.groups) {
      const label = group.paramList.itemRow.children[0].textContent.trim()
      const folder = this.getMarkdown(group.paramList, [label], changes, 4)
      if (folder) settings += `\n### ${label}\n\n${folder}`
    }

    const markdown = `# Debug settings\n\n## Changes\n\n${changes.length ? changes.join('\n') : 'No changes.'}\n\n## Settings\n${settings}`

    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown' }))
    link.download = 'debug-changes.md'
    link.click()
    URL.revokeObjectURL(link.href)
  }
}
