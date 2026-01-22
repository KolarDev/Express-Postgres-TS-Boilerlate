import { prisma } from '../lib/prisma';

export class DashboardService {
  static async getSummary() {
    const [totalBookings, revenueData, topDestinations] = await Promise.all([
      // 1. Total count of all bookings
      prisma.booking.count(),

      // 2. Total amount from successful payments
      prisma.payment.aggregate({
        where: { transactionStatus: 'SUCCESS' },
        _sum: { amount: true }
      }),

      // 3. Top Destination based on user choices
      prisma.booking.groupBy({
        by: ['destinationStopName'],
        _count: {
          destinationStopName: true
        },
        orderBy: {
          _count: {
            destinationStopName: 'desc'
          }
        },
        take: 5
      })
    ]);

    return {
      totalBookings,
      totalRevenue: revenueData._sum.amount || 0,
      topDestinations: topDestinations.map(item => ({
        name: item.destinationStopName,
        count: item._count.destinationStopName
      }))
    };
  }
}