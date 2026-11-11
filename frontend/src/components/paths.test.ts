import { myProfilePath, profilePath, profilePathFor, videoUploadPath } from '@/components/paths'

test('the upload path preselects the roadmap when given', () => {
  expect(videoUploadPath(null)).toBe('/trilhas/enviar')
  expect(videoUploadPath(7)).toBe('/trilhas/enviar?trilha=7')
})

test('profile paths point to the own profile for the signed-in user', () => {
  const session = { id: 3, username: 'marinaalves', email: 'marina@example.com', role: 'user', githubName: null } as const
  expect(myProfilePath).toBe('/perfil')
  expect(profilePath(5)).toBe('/perfil/5')
  expect(profilePathFor(session, 5)).toBe('/perfil/5')
  expect(profilePathFor(session, 3)).toBe('/perfil')
})
