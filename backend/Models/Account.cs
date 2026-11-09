namespace backend.Models;

public abstract class Account
{
    public int Id { get; set; }
    
    public required string Username { get; set; }
    public required string Email { get; set; }
    
    public DateTime CreationDate { get; set; }
    public DateTime? LastLogin { get; set; }
    public DateTime? DeletedWhen { get; set; }
}
