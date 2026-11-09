namespace backend.Models;

public class Team
{
    public int Id { get; set; }
    
    public required string Name { get; set; }
    
    public DateTime CreationDate { get; set; }
    public DateTime? DeletedWhen { get; set; }

    public required User Creator { get; set; }
    public required User Manager { get; set; }
    public List<User> Members { get; set; } = [];
    public required Metric Metrics { get; set; }
}
