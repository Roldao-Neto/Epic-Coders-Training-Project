namespace backend.Models;

public class StudyGroup
{
    public int Id { get; set; }
    
    public required string Name { get; set; }
    
    public DateTime? DeletedWhen { get; set; }

    public required User Creator { get; set; }
    public required User Manager { get; set; }
    public required List<User> Members { get; set; } = [];
}
