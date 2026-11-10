using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.EntityFrameworkCore;

using static EpicCoders.Tests.TestAccounts;

namespace EpicCoders.Tests.Services;

public class TeamServiceTests
{
    private readonly string _databaseName = Guid.NewGuid().ToString();

    [Fact]
    public async Task Create_MakesCallerCreatorManagerAndOnlyMember()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var before = DateTime.UtcNow;

        var team = await new TeamService(db).CreateAsync(alice.Id, "  Epic  ");

        Assert.Equal("Epic", team.Name);
        Assert.Same(alice, team.Creator);
        Assert.Same(alice, team.Manager);
        Assert.Same(alice, Assert.Single(team.Members));
        Assert.InRange(team.CreationDate, before, DateTime.UtcNow);
        Assert.Null(team.DeletedWhen);

        await using var fresh = CreateDatabase();
        var metrics = Assert.Single(fresh.Metrics, metric => fresh.Entry(metric).Property<int?>("TeamId").CurrentValue == team.Id);
        Assert.Equal(0, metrics.N_Attempts);
    }

    [Fact]
    public async Task Create_WhenCallerAlreadyInTeam_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new TeamService(db);
        await service.CreateAsync(alice.Id, "First");

        await Assert.ThrowsAsync<ConflictException>(() => service.CreateAsync(alice.Id, "Second"));
    }

    [Fact]
    public async Task Create_ByAdmin_Throws()
    {
        await using var db = CreateDatabase();
        var admin = await AddAdminAsync(db, "root");

        await Assert.ThrowsAsync<ForbiddenException>(() => new TeamService(db).CreateAsync(admin.Id, "Epic"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Create_WithBlankName_Throws(string name)
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");

        await Assert.ThrowsAsync<InvalidInputException>(() => new TeamService(db).CreateAsync(alice.Id, name));
    }

    [Fact]
    public async Task Rename_ByManager_ChangesName()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");

        var renamed = await service.RenameAsync(alice.Id, team.Id, "Epic Coders");

        Assert.Equal("Epic Coders", renamed.Name);
    }

    [Fact]
    public async Task Rename_ByNonManager_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");

        await Assert.ThrowsAsync<ForbiddenException>(() => service.RenameAsync(bob.Id, team.Id, "Hijacked"));
    }

    [Fact]
    public async Task Disband_SoftDeletesTeamAndFreesMembers()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");

        await service.DisbandAsync(alice.Id, team.Id);

        await using var fresh = CreateDatabase();
        var stored = await fresh.Teams.Include(t => t.Creator).Include(t => t.Manager).SingleAsync();
        Assert.NotNull(stored.DeletedWhen);
        Assert.Equal(alice.Id, stored.Creator.Id);
        Assert.Equal(alice.Id, stored.Manager.Id);
        Assert.Null((await fresh.Users.Include(u => u.Team).SingleAsync()).Team);
    }

    [Fact]
    public async Task Disband_ByNonManager_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");

        await Assert.ThrowsAsync<ForbiddenException>(() => service.DisbandAsync(bob.Id, team.Id));
    }

    [Fact]
    public async Task DisbandedTeam_IsNotFound()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");
        await service.DisbandAsync(alice.Id, team.Id);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(team.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.RenameAsync(alice.Id, team.Id, "Back"));
    }

    [Fact]
    public async Task List_ReturnsOnlyActiveTeams()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new TeamService(db);
        var disbanded = await service.CreateAsync(alice.Id, "Gone");
        await service.DisbandAsync(alice.Id, disbanded.Id);
        var active = await service.CreateAsync(bob.Id, "Active");

        var teams = await service.ListAsync();

        Assert.Equal(active.Id, Assert.Single(teams).Id);
        await using var fresh = CreateDatabase();
        Assert.Equal(2, await fresh.Teams.CountAsync());
    }

    [Fact]
    public async Task Create_AfterDisband_IsAllowed()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new TeamService(db);
        var first = await service.CreateAsync(alice.Id, "First");
        await service.DisbandAsync(alice.Id, first.Id);

        var second = await service.CreateAsync(alice.Id, "Second");

        Assert.NotEqual(first.Id, second.Id);
    }

    [Fact]
    public async Task Join_AddsCallerAsMember()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");

        var joined = await service.JoinAsync(bob.Id, team.Id);

        Assert.Equal([alice.Id, bob.Id], joined.Members.Select(member => member.Id).Order());
        Assert.Equal(alice.Id, joined.Manager.Id);
    }

    [Fact]
    public async Task Join_FullTeam_Throws()
    {
        await using var db = CreateDatabase();
        var service = new TeamService(db);
        var team = await service.CreateAsync((await AddUserAsync(db, "alice")).Id, "Epic");
        await service.JoinAsync((await AddUserAsync(db, "bob")).Id, team.Id);
        await service.JoinAsync((await AddUserAsync(db, "carol")).Id, team.Id);
        var dave = await AddUserAsync(db, "dave");

        await Assert.ThrowsAsync<ConflictException>(() => service.JoinAsync(dave.Id, team.Id));
        Assert.Equal(TeamService.MaxMembers, (await service.GetAsync(team.Id)).Members.Count);
    }

    [Fact]
    public async Task Join_WhenAlreadyInTeam_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new TeamService(db);
        var aliceTeam = await service.CreateAsync(alice.Id, "Alice");
        await service.CreateAsync(bob.Id, "Bob");

        await Assert.ThrowsAsync<ConflictException>(() => service.JoinAsync(bob.Id, aliceTeam.Id));
    }

    [Fact]
    public async Task Join_ByAdmin_Throws()
    {
        await using var db = CreateDatabase();
        var service = new TeamService(db);
        var team = await service.CreateAsync((await AddUserAsync(db, "alice")).Id, "Epic");
        var admin = await AddAdminAsync(db, "root");

        await Assert.ThrowsAsync<ForbiddenException>(() => service.JoinAsync(admin.Id, team.Id));
    }

    [Fact]
    public async Task Join_DisbandedTeam_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");
        await service.DisbandAsync(alice.Id, team.Id);

        await Assert.ThrowsAsync<NotFoundException>(() => service.JoinAsync(bob.Id, team.Id));
    }

    [Fact]
    public async Task Leave_FreesMember()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");
        await service.JoinAsync(bob.Id, team.Id);

        await service.LeaveAsync(bob.Id, team.Id);

        await using var fresh = CreateDatabase();
        Assert.Null((await fresh.Users.Include(u => u.Team).SingleAsync(u => u.Id == bob.Id)).Team);
        Assert.Equal(alice.Id, Assert.Single((await new TeamService(fresh).GetAsync(team.Id)).Members).Id);
    }

    [Fact]
    public async Task Leave_ByNonMember_Throws()
    {
        await using var db = CreateDatabase();
        var bob = await AddUserAsync(db, "bob");
        var service = new TeamService(db);
        var team = await service.CreateAsync((await AddUserAsync(db, "alice")).Id, "Epic");

        await Assert.ThrowsAsync<ConflictException>(() => service.LeaveAsync(bob.Id, team.Id));
    }

    [Fact]
    public async Task Leave_ByManager_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");
        await service.JoinAsync((await AddUserAsync(db, "bob")).Id, team.Id);

        await Assert.ThrowsAsync<ConflictException>(() => service.LeaveAsync(alice.Id, team.Id));
    }

    [Fact]
    public async Task TransferManager_MovesManagementAndLetsOldManagerLeave()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");
        await service.JoinAsync(bob.Id, team.Id);

        var transferred = await service.TransferManagerAsync(alice.Id, team.Id, bob.Id);

        Assert.Equal(bob.Id, transferred.Manager.Id);
        Assert.Equal(alice.Id, transferred.Creator.Id);

        await service.LeaveAsync(alice.Id, team.Id);
        await Assert.ThrowsAsync<ForbiddenException>(() => service.RenameAsync(alice.Id, team.Id, "Mine"));
    }

    [Fact]
    public async Task TransferManager_ByNonManager_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var bob = await AddUserAsync(db, "bob");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");
        await service.JoinAsync(bob.Id, team.Id);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.TransferManagerAsync(bob.Id, team.Id, bob.Id));
    }

    [Fact]
    public async Task TransferManager_ToNonMemberOrSelf_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var outsider = await AddUserAsync(db, "outsider");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");

        await Assert.ThrowsAsync<ConflictException>(() => service.TransferManagerAsync(alice.Id, team.Id, outsider.Id));
        await Assert.ThrowsAsync<ConflictException>(() => service.TransferManagerAsync(alice.Id, team.Id, alice.Id));
    }

    [Fact]
    public async Task GetMetrics_ReflectsMemberAttempts()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var team = await new TeamService(db).CreateAsync(alice.Id, "Epic");
        var question = await TestContent.AddQuestionAsync(db);
        await new QuestionService(db, TestLimits.Default).RecordAttemptAsync(alice.Id, question.Id, Verdict.Accepted);
        await new QuestionService(db, TestLimits.Default).RecordAttemptAsync(alice.Id, question.Id, Verdict.WrongAnswer);

        var metrics = await new TeamService(db).GetMetricsAsync(team.Id);

        Assert.Equal(2, metrics.N_Attempts);
        Assert.Equal(1, metrics.N_Accepted);
        Assert.Equal(1, metrics.N_WrongAnswer);
    }

    [Fact]
    public async Task GetMetrics_WhenDisbandedOrMissing_Throws()
    {
        await using var db = CreateDatabase();
        var alice = await AddUserAsync(db, "alice");
        var service = new TeamService(db);
        var team = await service.CreateAsync(alice.Id, "Epic");
        await service.DisbandAsync(alice.Id, team.Id);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetMetricsAsync(team.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetMetricsAsync(999));
    }

    private AppDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(_databaseName)
            .Options);
}
