#!/usr/bin/env node
// 安裝完整版 taste-skill 到 .claude/skills/design-taste-frontend（已被 git 忽略）。
// 固定在指定 commit，並加上 disable-model-invocation，只在手動輸入 /design-taste-frontend 時啟用。
import { execFileSync } from 'node:child_process'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = 'https://github.com/leonxlnx/taste-skill.git'
const COMMIT = '952435f63acece7d2fcb4b4d3c1786c1c43603e0'
const SKILL_NAME = 'design-taste-frontend'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const target = path.join(root, '.claude', 'skills', SKILL_NAME)

function git(args, cwd) {
  execFileSync('git', args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] })
}

const tmp = await mkdtemp(path.join(os.tmpdir(), 'taste-skill-'))
try {
  console.log(`下載 taste-skill（commit ${COMMIT.slice(0, 7)}）…`)
  git(['init', '-q'], tmp)
  git(['fetch', '-q', '--depth', '1', REPO, COMMIT], tmp)
  git(['checkout', '-q', 'FETCH_HEAD'], tmp)

  await rm(target, { recursive: true, force: true })
  await cp(path.join(tmp, 'skills', 'taste-skill'), target, { recursive: true })

  const skillPath = path.join(target, 'SKILL.md')
  const skill = await readFile(skillPath, 'utf8')
  const nameLine = new RegExp(`^name: ${SKILL_NAME}\\r?$`, 'm')
  if (!nameLine.test(skill)) {
    throw new Error(`SKILL.md 找不到「name: ${SKILL_NAME}」，上游格式可能改了，請手動檢查。`)
  }
  const patched = skill.replace(nameLine, (line) => `${line}\ndisable-model-invocation: true`)
  await writeFile(skillPath, patched)

  console.log(`完成：${path.relative(root, target)}`)
  console.log(`在 Claude Code 輸入 /${SKILL_NAME} 使用；不會自動觸發。`)
} finally {
  await rm(tmp, { recursive: true, force: true })
}
