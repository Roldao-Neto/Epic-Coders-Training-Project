namespace backend.Models;

public class Video
{
    public int Id { get; set; }
    
    public required string Url { get; set; }
    public required string Title { get; set; }
    public TimeSpan Duration { get; set; }
    
    public DateTime? DeletedWhen { get; set; }

    public List<Question> Questions { get; set; } = [];
    public List<Comment> Comments { get; set; } = [];
    public List<User> Likes { get; set; } = [];
    public List<User> Dislikes { get; set; } = [];
}
