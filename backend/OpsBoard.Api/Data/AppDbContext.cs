using Microsoft.EntityFrameworkCore;

namespace OpsBoard.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<Client> Clients => Set<Client>();
    public DbSet<Invoice> Invoices => Set<Invoice>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<Order> Orders => Set<Order>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<AppUser>(e =>
        {
            e.HasIndex(u => u.Email).IsUnique();
            e.Property(u => u.Email).HasMaxLength(200);
            e.Property(u => u.Role).HasMaxLength(20);
        });

        b.Entity<Client>(e =>
        {
            e.Property(c => c.Id).HasMaxLength(32);
            e.Property(c => c.Company).HasMaxLength(200);
            e.Property(c => c.Email).HasMaxLength(200);
        });

        b.Entity<Invoice>(e =>
        {
            e.Property(i => i.Id).HasMaxLength(32);
            e.HasIndex(i => i.Number).IsUnique();
            e.Property(i => i.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(i => i.TaxRate).HasPrecision(5, 4);
            e.HasOne<Client>().WithMany().HasForeignKey(i => i.ClientId).OnDelete(DeleteBehavior.Restrict);
            e.OwnsMany(i => i.Lines, l =>
            {
                l.ToTable("InvoiceLines");
                l.WithOwner().HasForeignKey("InvoiceId");
                l.Property<int>("Id");
                l.HasKey("Id");
                l.Property(x => x.UnitPrice).HasPrecision(18, 2);
            });
        });

        b.Entity<Product>(e =>
        {
            e.Property(p => p.Id).HasMaxLength(32);
            e.HasIndex(p => p.Sku).IsUnique();
            e.Property(p => p.Price).HasPrecision(18, 2);
            e.Property(p => p.Cost).HasPrecision(18, 2);
            e.Property(p => p.RowVersion).IsRowVersion();
        });

        b.Entity<Order>(e =>
        {
            e.Property(o => o.Id).HasMaxLength(32);
            e.HasIndex(o => o.Number).IsUnique();
            e.Property(o => o.Status).HasConversion<string>().HasMaxLength(20);
            e.HasOne<Client>().WithMany().HasForeignKey(o => o.ClientId).OnDelete(DeleteBehavior.Restrict);
            e.OwnsMany(o => o.Lines, l =>
            {
                l.ToTable("OrderLines");
                l.WithOwner().HasForeignKey("OrderId");
                l.Property<int>("Id");
                l.HasKey("Id");
                l.Property(x => x.UnitPrice).HasPrecision(18, 2);
                l.Property(x => x.ProductId).HasMaxLength(32);
            });
        });
    }
}
