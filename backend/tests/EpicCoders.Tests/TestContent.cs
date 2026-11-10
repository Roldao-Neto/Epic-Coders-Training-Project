using backend.Data;
using backend.Models;

namespace EpicCoders.Tests;

internal static class TestContent
{
    public static async Task<Question> AddQuestionAsync(AppDbContext db, string title = "Two Sum", bool deleted = false, Video? video = null, Account? author = null, bool isExternal = false)
    {
        var question = new Question
        {
            Title = title,
            IsExternal = isExternal,
            QuestionPath = isExternal ? "https://example.com/q" : "questions/two-sum.md",
            Author = author,
            Metric = new Metric(),
            Likes = [],
            Dislikes = [],
            VideoSolution = video,
            DeletedWhen = deleted ? DateTime.UtcNow : null
        };
        db.Questions.Add(question);
        await db.SaveChangesAsync();
        return question;
    }

    public static async Task<Video> AddVideoAsync(AppDbContext db, string title = "Two Sum solved", bool deleted = false, Account? author = null, Roadmap? roadmap = null, VideoStatus status = VideoStatus.Approved, int position = 0)
    {
        var video = new Video
        {
            Title = title,
            Url = "https://example.com/video",
            Duration = TimeSpan.FromMinutes(5),
            Author = author,
            Roadmap = roadmap,
            Status = status,
            Position = position,
            DeletedWhen = deleted ? DateTime.UtcNow : null
        };
        db.Videos.Add(video);
        await db.SaveChangesAsync();
        return video;
    }

    public static async Task<Roadmap> AddRoadmapAsync(AppDbContext db, string title = "Graphs", bool isOpenAccess = false, bool deleted = false, Roadmap? parent = null, int position = 0)
    {
        var roadmap = new Roadmap
        {
            Title = title,
            IsOpenAccess = isOpenAccess,
            Videos = [],
            Father = parent,
            Position = position,
            DeletedWhen = deleted ? DateTime.UtcNow : null
        };
        db.Roadmaps.Add(roadmap);
        await db.SaveChangesAsync();
        return roadmap;
    }
}
