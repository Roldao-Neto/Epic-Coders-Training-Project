using backend.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Data.Configurations;

public class TeamConfiguration : IEntityTypeConfiguration<Team>
{
    public void Configure(EntityTypeBuilder<Team> builder)
    {
        builder.Property(team => team.Name).HasColumnType("text");

        builder.HasOne(team => team.Creator)
            .WithMany()
            .HasForeignKey("CreatorId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(team => team.Manager)
            .WithMany()
            .HasForeignKey("ManagerId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(team => team.Members)
            .WithOne(user => user.Team)
            .HasForeignKey("TeamId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(team => team.Metrics)
            .WithOne()
            .HasForeignKey<Metric>("TeamId")
            .OnDelete(DeleteBehavior.Restrict);
    }
}
