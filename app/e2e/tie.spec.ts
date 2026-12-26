import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const NAMES = ['Anna', 'Bea', 'Carl', 'Dora']
/** Two pairs voting for each other: every player gets exactly one vote, whatever the pass order. */
const TIE_TARGET: Record<string, string> = { Anna: 'Bea', Bea: 'Anna', Carl: 'Dora', Dora: 'Carl' }

async function slide(page: Page, testId: string) {
  const track = page.getByTestId(testId)
  await expect(track).toBeVisible()
  const box = (await track.boundingBox())!
  const cy = box.y + box.height / 2
  await page.mouse.move(box.x + 28, cy)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 6, cy, { steps: 10 })
  await page.mouse.up()
}

/** One full clue cycle: every active player types a unique clue. */
async function clueCycle(page: Page, tag: string) {
  for (let i = 0; i < NAMES.length; i++) {
    await page.getByTestId('clues.input').fill(`${tag}${i}`)
    await page.getByTestId('clues.confirm').click()
  }
}

/** Pass the phone round and cast the four mutually cancelling ballots. */
async function voteATie(page: Page) {
  for (let i = 0; i < NAMES.length; i++) {
    await slide(page, 'handoff.slide')
    await expect(page.getByTestId('vote.confirm')).toBeVisible()
    // The voter is the one name missing from the candidate rows.
    const present = await Promise.all(
      NAMES.map((n) => page.getByTestId(`vote.candidate.${n}`).count()),
    )
    const voter = NAMES[present.indexOf(0)]
    await page.getByTestId(`vote.candidate.${TIE_TARGET[voter]}`).click()
    await page.getByTestId('vote.confirm').click()
  }
}

test('after a tie the table chooses: vote again at once, or one more clue round', async ({ page }) => {
  await page.goto('/')
  for (const name of NAMES) {
    await page.getByTestId('setup.name-input').fill(name)
    await page.getByTestId('setup.name-add').click()
  }
  await page.getByTestId('setup.start').click()
  await page.getByTestId('score.next-round').click()

  for (let i = 0; i < NAMES.length; i++) {
    await slide(page, 'handoff.slide')
    await slide(page, 'reveal.slide-next')
  }
  await clueCycle(page, 'eerste')
  await clueCycle(page, 'tweede')
  await page.getByTestId('clues.go-vote').click()

  // Tie #1: both choices are offered, no stakes warning yet.
  await voteATie(page)
  await expect(page.getByText('GELIJKSPEL #1')).toBeVisible()
  await expect(page.getByTestId('verdict.revote')).toHaveText('OPNIEUW STEMMEN')
  await expect(page.getByTestId('verdict.continue')).toHaveText('NOG EEN HINTRONDE')
  await expect(page.getByText('Nog één gelijkspel en de Charlatans winnen')).toHaveCount(0)

  // Vote again: straight back to the ballot pass, no clue round in between.
  await page.getByTestId('verdict.revote').click()
  await expect(page.getByTestId('handoff.slide')).toBeVisible()
  await expect(page.getByTestId('clues.input')).toHaveCount(0)

  // Tie #2: the stakes warning appears; this time take the clue round.
  await voteATie(page)
  await expect(page.getByText('GELIJKSPEL #2')).toBeVisible()
  await expect(page.getByText('Nog één gelijkspel en de Charlatans winnen')).toBeVisible()
  await page.getByTestId('verdict.continue').click()
  await expect(page.getByTestId('clues.input')).toBeVisible()
  await expect(page.getByText('Nog één gelijkspel en de Charlatans winnen')).toBeVisible()
  await clueCycle(page, 'derde')
  await page.getByTestId('clues.go-vote').click()

  // Tie #3 ends the round: one Continue button, no revote, and the banner is the loud block.
  await voteATie(page)
  const banner = page.getByText('DERDE GELIJKSPEL — DE CHARLATANS WINNEN')
  await expect(banner).toBeVisible()
  await expect(banner).toHaveCSS('background-color', 'rgb(250, 250, 250)')
  await expect(page.getByTestId('verdict.revote')).toHaveCount(0)
  await page.getByTestId('verdict.continue').click()
  await expect(page.getByTestId('result.screen')).toBeVisible()
  await expect(page.getByText('DE CHARLATANS WINNEN')).toBeVisible()
})
