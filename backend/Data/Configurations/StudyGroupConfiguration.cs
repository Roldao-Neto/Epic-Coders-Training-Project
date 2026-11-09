using backend.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Data.Configurations;

public class StudyGroupConfiguration : IEntityTypeConfiguration<StudyGroup>
{
    public void Configure(EntityTypeBuilder<StudyGroup> builder)
    {
        builder.Property(studyGroup => studyGroup.Name).HasColumnType("text");

        builder.HasOne(studyGroup => studyGroup.Creator)
            .WithMany()
            .HasForeignKey("CreatorId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(studyGroup => studyGroup.Manager)
            .WithMany()
            .HasForeignKey("ManagerId")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(studyGroup => studyGroup.Members)
            .WithMany(user => user.StudyGroups)
            .UsingEntity<Dictionary<string, object>>(
                "StudyGroupMembers",
                user => user.HasOne<User>().WithMany().HasForeignKey("UserId").OnDelete(DeleteBehavior.Restrict),
                studyGroup => studyGroup.HasOne<StudyGroup>().WithMany().HasForeignKey("StudyGroupId").OnDelete(DeleteBehavior.Restrict),
                join =>
                {
                    join.ToTable("StudyGroupMembers");
                    join.HasKey("StudyGroupId", "UserId");
                });
    }
}
