using backend.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Data.Configurations;

public class AccountConfiguration : IEntityTypeConfiguration<Account>
{
    public void Configure(EntityTypeBuilder<Account> builder)
    {
        builder.ToTable("Accounts");

        builder.Property<string>("AccountType").HasMaxLength(8);
        
        builder.HasDiscriminator<string>("AccountType")
            .HasValue<User>("user")
            .HasValue<Admin>("admin");

        builder.Property(account => account.Username).HasMaxLength(39);
        builder.Property(account => account.Email).HasMaxLength(254);

        builder.HasIndex(account => account.Username).IsUnique();
        builder.HasIndex(account => account.Email).IsUnique();
    }
}
