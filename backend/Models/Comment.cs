namespace backend.Models;

public class Comment
{
    public int Id { get; set; }
    
    public required string Text { get; set; }
    
    public required DateTime Date { get; set; }
    public DateTime? DeletedWhen { get; set; }

    public Comment? Parent { get; set; }
    public List<Comment> Comments { get; set; } = [];
    public required Account Author { get; set; }
}
