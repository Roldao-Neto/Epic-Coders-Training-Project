using backend.Data;
using backend.Services;

using Microsoft.EntityFrameworkCore;

using static EpicCoders.Tests.TestAccounts;

namespace EpicCoders.Tests.Services;

public class StudyGroupServiceTests
{
    private readonly string _databaseName = Guid.NewGuid().ToString();

    [Fact]
    public async Task Create_MakesCallerCreatorManagerAndOnlyMember()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");

        var group = await new StudyGroupService(db).CreateAsync(alice.Id, "  Graphs  ");

        Assert.Equal("Graphs", group.Name);
        Assert.Same(alice, group.Creator);
        Assert.Same(alice, group.Manager);
        Assert.Same(alice, Assert.Single(group.Members));
        Assert.Null(group.DeletedWhen);
    }

    [Fact]
    public async Task Create_HasNoPerUserLimit()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new StudyGroupService(db);

        await service.CreateAsync(alice.Id, "First");
        await service.CreateAsync(alice.Id, "Second");

        Assert.Equal(2, (await service.ListAsync()).Count);
    }

    [Fact]
    public async Task Create_ByAdmin_Throws()
    {
        await using var db = CreateDatabase();
        var admin = await AddAdminAsync(db, "root");

        await Assert.ThrowsAsync<ForbiddenException>(() => new StudyGroupService(db).CreateAsync(admin.Id, "Graphs"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Create_WithBlankName_Throws(string name)
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");

        await Assert.ThrowsAsync<InvalidInputException>(() => new StudyGroupService(db).CreateAsync(alice.Id, name));
    }

    [Fact]
    public async Task Rename_ByManager_ChangesName()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");

        var renamed = await service.RenameAsync(alice.Id, group.Id, "Trees");

        Assert.Equal("Trees", renamed.Name);
    }

    [Fact]
    public async Task Rename_WithBlankName_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");

        await Assert.ThrowsAsync<InvalidInputException>(() => service.RenameAsync(alice.Id, group.Id, " "));
    }

    [Fact]
    public async Task RenameAndDisband_ByNonManager_Throw()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");

        await Assert.ThrowsAsync<ForbiddenException>(() => service.RenameAsync(bob.Id, group.Id, "Hijacked"));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.DisbandAsync(bob.Id, group.Id));
    }

    [Fact]
    public async Task RenameAndDisband_ByAdmin_Throw()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var admin = await AddAdminAsync(db, "root");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");

        await Assert.ThrowsAsync<ForbiddenException>(() => service.RenameAsync(admin.Id, group.Id, "Hijacked"));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.DisbandAsync(admin.Id, group.Id));
    }

    [Fact]
    public async Task Disband_SoftDeletesGroupAndKeepsMembers()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");

        await service.DisbandAsync(alice.Id, group.Id);

        await using var fresh = CreateDatabase();
        var stored = await fresh.StudyGroups.Include(g => g.Members).SingleAsync();
        Assert.NotNull(stored.DeletedWhen);
        Assert.Equal(alice.Id, Assert.Single(stored.Members).Id);
    }

    [Fact]
    public async Task DisbandedGroup_IsNotFoundAndNotListed()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new StudyGroupService(db);
        var gone = await service.CreateAsync(alice.Id, "Gone");
        var active = await service.CreateAsync(alice.Id, "Active");
        await service.DisbandAsync(alice.Id, gone.Id);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(gone.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.RenameAsync(alice.Id, gone.Id, "Back"));
        await Assert.ThrowsAsync<NotFoundException>(() => service.DisbandAsync(alice.Id, gone.Id));
        Assert.Equal(active.Id, Assert.Single(await service.ListAsync()).Id);
    }

    [Fact]
    public async Task Get_UnknownGroup_Throws()
    {
        await using var db = CreateDatabase();

        await Assert.ThrowsAsync<NotFoundException>(() => new StudyGroupService(db).GetAsync(999));
    }

    [Fact]
    public async Task Join_AddsCallerAndAllowsSeveralGroups()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new StudyGroupService(db);
        var first = await service.CreateAsync(alice.Id, "First");
        var second = await service.CreateAsync(alice.Id, "Second");

        await service.JoinAsync(bob.Id, first.Id);
        var joined = await service.JoinAsync(bob.Id, second.Id);

        Assert.Contains(joined.Members, member => member.Id == bob.Id);
        Assert.Contains((await service.GetAsync(first.Id)).Members, member => member.Id == bob.Id);
    }

    [Fact]
    public async Task Join_Twice_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");
        await service.JoinAsync(bob.Id, group.Id);

        await Assert.ThrowsAsync<ConflictException>(() => service.JoinAsync(bob.Id, group.Id));
        await Assert.ThrowsAsync<ConflictException>(() => service.JoinAsync(alice.Id, group.Id));
    }

    [Fact]
    public async Task Join_ByAdmin_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var admin = await AddAdminAsync(db, "root");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");

        await Assert.ThrowsAsync<ForbiddenException>(() => service.JoinAsync(admin.Id, group.Id));
    }

    [Fact]
    public async Task Join_DisbandedGroup_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");
        await service.DisbandAsync(alice.Id, group.Id);

        await Assert.ThrowsAsync<NotFoundException>(() => service.JoinAsync(bob.Id, group.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.LeaveAsync(bob.Id, group.Id));
    }

    [Fact]
    public async Task Leave_RemovesMembership()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");
        await service.JoinAsync(bob.Id, group.Id);

        await service.LeaveAsync(bob.Id, group.Id);

        var stored = await service.GetAsync(group.Id);
        Assert.Equal(alice.Id, Assert.Single(stored.Members).Id);
    }

    [Fact]
    public async Task Leave_ByNonMember_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");

        await Assert.ThrowsAsync<ConflictException>(() => service.LeaveAsync(bob.Id, group.Id));
    }

    [Fact]
    public async Task Leave_ByManager_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");

        await Assert.ThrowsAsync<ConflictException>(() => service.LeaveAsync(alice.Id, group.Id));
    }

    [Fact]
    public async Task TransferManager_MovesRightsAndKeepsCreator()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");
        await service.JoinAsync(bob.Id, group.Id);

        var transferred = await service.TransferManagerAsync(alice.Id, group.Id, bob.Id);

        Assert.Same(bob, transferred.Manager);
        Assert.Same(alice, transferred.Creator);
        await Assert.ThrowsAsync<ForbiddenException>(() => service.RenameAsync(alice.Id, group.Id, "Trees"));
        Assert.Equal("Trees", (await service.RenameAsync(bob.Id, group.Id, "Trees")).Name);
    }

    [Fact]
    public async Task TransferManager_ByNonManager_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");
        await service.JoinAsync(bob.Id, group.Id);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.TransferManagerAsync(bob.Id, group.Id, bob.Id));
    }

    [Fact]
    public async Task TransferManager_ToSelf_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");

        await Assert.ThrowsAsync<ConflictException>(() => service.TransferManagerAsync(alice.Id, group.Id, alice.Id));
    }

    [Fact]
    public async Task TransferManager_ToNonMember_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new StudyGroupService(db);
        var group = await service.CreateAsync(alice.Id, "Graphs");

        await Assert.ThrowsAsync<ConflictException>(() => service.TransferManagerAsync(alice.Id, group.Id, bob.Id));
    }

    private AppDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(_databaseName)
            .Options);
}
