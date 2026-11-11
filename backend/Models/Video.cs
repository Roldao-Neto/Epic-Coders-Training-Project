namespace backend.Models;

public class Video
{
    public int Id { get; set; }
    
    public required string Url { get; set; }
    public required string Title { get; set; }
    public TimeSpan Duration { get; set; }
    
    public VideoStatus Status { get; set; }
    public string? RejectionReason { get; set; }
    public int Position { get; set; }

    public DateTime? DeletedWhen { get; set; }

    public Account? Author { get; set; }
    public Roadmap? Roadmap { get; set; }

    public List<Question> Questions { get; set; } = [];
    public List<Comment> Comments { get; set; } = [];
    public List<User> Likes { get; set; } = [];
    public List<User> Dislikes { get; set; } = [];
}
