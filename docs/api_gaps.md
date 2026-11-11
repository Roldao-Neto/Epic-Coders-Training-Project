# API Gaps

Design needs the backend does not cover yet, and what the frontend does meanwhile.

| Design need | Missing endpoint or field | Current workaround |
| --- | --- | --- |
| Like / dislike buttons pressed on load | `liked` / `disliked` on `GET /api/videos/{id}` and `GET /api/questions/{id}` | `aria-pressed` starts `false`, set from the toggle response |
| "Suas tentativas" history on the question detail | Per-question attempt list for the current user | Only the current status (solved / last verdict) from `GET /api/users/me` |
| Roadmap description lead | `description` on roadmaps | No lead on roots; children show "Subtrilha de <pai>." |
| "n vídeos · total" on subtrilha rows and cards | Video count and total duration on `children` summaries | List cards omit them; the detail requests one `GET /api/roadmaps/{id}` per child |
| Moderation "Comentários" tab | Admin feed of recent comments | Tab omitted; admins remove comments on the video page |
| Moderation "Questões" tab | Admin feed of questions to review | Tab omitted; admins edit or remove questions on their pages |
| "há 2 h" on pending video cards | Upload date on videos | Omitted |
| "n vídeos rejeitados" on banned users | Rejected-video count per banned user | Omitted; row shows `@username` and the ban date |
| Opening internal statements and solutions | An endpoint serving internal statement / solution files | Paths shown as mono text, not links |
| Solved date on profile lists | Solve date on `solved` entries | Omitted |
| "4 tentativas" on tried questions | Attempt count per question on `tried` entries | Omitted; last verdict only |
| Problem code ("1365D") in list meta | External problem code on questions | Origin host only |
| Display name on other users' profiles | `githubName` on `GET /api/users/{id}` | `username` as the name |
| Author names linking to profiles | Author role (or a user-only flag) on video, question and comment authors | Authors not linked |
