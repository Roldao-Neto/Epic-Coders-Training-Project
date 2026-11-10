using backend.Models;
using Microsoft.EntityFrameworkCore;

namespace backend.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Account> Accounts { get; set; }
    public DbSet<User> Users { get; set; }
    public DbSet<Admin> Admins { get; set; }
    public DbSet<Metric> Metrics { get; set; }
    public DbSet<Team> Teams { get; set; }
    public DbSet<StudyGroup> StudyGroups { get; set; }
    public DbSet<Question> Questions { get; set; }
    public DbSet<Video> Videos { get; set; }
    public DbSet<Roadmap> Roadmaps { get; set; }
    public DbSet<Comment> Comments { get; set; }
    public DbSet<SessionTicket> SessionTickets { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder) => modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
}
